import { useCallback, useEffect, useRef, useState } from 'react';
import {
  calibration,
  csv,
  distance,
  observationOrigin,
  pixelSize,
  validateObservation,
  validatePoint,
  validateSession,
} from '../core.js';
import { LIMITS, EXAMPLE_IDENTITY } from '../session-limits.js';
import { preparedSpecimen, preparedCalibration } from '../prepared-specimens.js';
import {
  inspectImage,
  openSession,
  serializeSession,
  assertSessionSize,
} from '../session.js';
import {
  imageFormDefaults,
  validateDraft,
  writeCheckpoint,
  readCheckpoint,
  draftKey,
  recoveryLabels,
} from '../drafts.js';
import {
  assetPath,
  decodeRaster,
  download,
  OBSERVATION_FIELDS,
  readDataURL,
} from '../browser-io.js';

const COORDINATES = ['x1', 'y1', 'x2', 'y2'];
const emptyRecovery = () => ({ pending: null, message: '', corrupt: false });
const formWithPoints = (form, points) => ({
  ...form,
  ...Object.fromEntries(
    COORDINATES.map((id, i) => [
      id,
      String(points[Math.floor(i / 2)]?.[i % 2] ?? ''),
    ]),
  ),
});
const draftOf = (state) => ({
  points: state.points.map((point) => [...point]),
  form: { ...state.form },
});

function sessionOf(state) {
  return {
    version: 2,
    saved_at: new Date().toISOString(),
    image: { ...state.image, raster: { ...state.image.raster } },
    scale: state.scale,
    calibrationId: state.calibrationId,
    ...(state.displayRecipe && { display_recipe: state.displayRecipe }),
    reference: state.reference ? structuredClone(state.reference) : null,
    rows: state.rows.map((row) => ({ ...row, origin: observationOrigin(row) })),
    draft: draftOf(state),
  };
}

function recoveryFor(image) {
  try {
    const pending = readCheckpoint(sessionStorage, image);
    const labels = recoveryLabels(sessionStorage);
    return {
      pending,
      corrupt: false,
      message: pending
        ? 'A local recovery checkpoint matches this image. Recover it or discard it before this tab can checkpoint new edits. Recovering replaces the current in-memory session.'
        : labels.length
          ? 'Recovery data is waiting for: ' +
            labels.join(', ') +
            '. Open the matching original image/session to recover it. Image files are not automatically stored.'
          : '',
    };
  } catch (error) {
    return {
      pending: null,
      corrupt: true,
      message:
        error.message +
        ' Download current work before discarding the corrupt checkpoint.',
    };
  }
}

async function preparedExample(datasets, signal) {
  const response = await fetch(assetPath('assets/examplehuman-dna.png'), {
    signal,
  });
  if (!response.ok) throw new Error('The built-in image could not be loaded.');
  const inspected = await inspectImage(
    {
      id: EXAMPLE_IDENTITY.id,
      name: 'EXAMPLEHUMAN / DNA · D03f00',
      src: await readDataURL(await response.blob()),
      example: true,
      sha256: EXAMPLE_IDENTITY.originalSha256,
      source: EXAMPLE_IDENTITY.source,
    },
    decodeRaster,
  );
  const rows = datasets.demo.map((row) => ({
    ...row,
    origin: 'AI_PREPARED_EXAMPLE',
    x1_px: +row.x1_px,
    y1_px: +row.y1_px,
    x2_px: +row.x2_px,
    y2_px: +row.y2_px,
    distance_px: +row.distance_px,
    um_per_px: null,
    distance_um: null,
    calibration_id: null,
  }));
  return { inspected, rows };
}

// React owns the model. The ref exposes the latest committed event transition to
// async saves and browser lifecycle callbacks, avoiding stale closure snapshots.
export function usePeerWorkbench(onImageOpened) {
  const [model, setModel] = useState(() => ({
    datasets: null,
    image: null,
    bitmap: null,
    rows: [],
    points: [],
    scale: null,
    calibrationId: null,
    reference: null,
    form: imageFormDefaults(),
    dirty: false,
    revision: 0,
    loading: true,
    saving: false,
    notice: { text: '', error: false },
    warning: '',
    loadError: '',
    recovery: emptyRecovery(),
    draftStatus:
      'Download a session to preserve image, records and unfinished draft.',
  }));
  const latest = useRef(model);
  const imageRequest = useRef(0);
  const noticeTimer = useRef(null);
  const storageWarning = useRef('');

  const update = useCallback((recipe) => {
    const next = recipe(latest.current);
    latest.current = next;
    setModel(next);
  }, []);
  const edit = (recipe) =>
    update((state) => ({
      ...recipe(state),
      dirty: true,
      revision: state.revision + 1,
    }));
  const announce = useCallback(
    (text, error = false) => {
      clearTimeout(noticeTimer.current);
      update((state) => ({ ...state, notice: { text, error } }));
      noticeTimer.current = setTimeout(
        () =>
          update((state) => ({ ...state, notice: { text: '', error: false } })),
        7000,
      );
    },
    [update],
  );
  const attempt = (operation) => {
    try {
      operation();
    } catch (error) {
      announce(error.message, true);
    }
  };

  const persistDraft = useCallback(() => {
    const state = latest.current;
    if (
      !state.image ||
      !state.dirty ||
      state.recovery.pending ||
      state.recovery.corrupt
    )
      return;
    try {
      writeCheckpoint(sessionStorage, sessionOf(state), draftOf(state));
      update((current) => ({
        ...current,
        draftStatus:
          'Draft and records checkpointed in this tab. Reopen the matching image/session after a reload to recover; image pixels are not autosaved.',
      }));
      storageWarning.current = '';
    } catch (error) {
      update((current) => ({ ...current, draftStatus: error.message }));
      if (storageWarning.current !== error.message)
        announce(error.message, true);
      storageWarning.current = error.message;
    }
  }, [announce, update]);

  useEffect(() => {
    if (!model.dirty) return;
    const timer = setTimeout(persistDraft, 150);
    return () => clearTimeout(timer);
  }, [model.revision, model.dirty, model.recovery, persistDraft]);
  useEffect(() => {
    const beforeUnload = (event) => {
      if (!latest.current.dirty) return;
      persistDraft();
      event.preventDefault();
      event.returnValue = '';
    };
    const visibility = () => {
      if (document.hidden) persistDraft();
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('pagehide', persistDraft);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('pagehide', persistDraft);
      document.removeEventListener('visibilitychange', visibility);
      clearTimeout(noticeTimer.current);
    };
  }, [persistDraft]);

  const replaceImage = useCallback(
    (inspected, rows = [], session = null) => {
      if (session?.draft) validateDraft(session.draft, inspected.image.raster);
      update((state) => {
        const scale = session?.scale ?? null;
        const reference = session?.reference ?? null;
        const form = session?.draft?.form ?? {
          ...imageFormDefaults({
            example: inspected.image.example,
            observer: state.form.observer,
          }),
          'pixel-size': scale === null ? '' : String(scale),
          'calibration-source': reference?.source ?? '',
        };
        return {
          ...state,
          image: inspected.image,
          bitmap: inspected.bitmap,
          imageLoadId: (state.imageLoadId ?? 0) + 1,
          rows,
          points: session?.draft?.points.map((point) => [...point]) ?? [],
          form: { ...form },
          scale,
          reference,
          calibrationId: session?.calibrationId ?? null,
          displayRecipe: session?.display_recipe,
          dirty: false,
          revision: state.revision + 1,
          loading: false,
          loadError: '',
          warning: inspected.warning,
          recovery: recoveryFor(inspected.image),
          draftStatus:
            'Download a session to preserve the image and all observations. Local draft recovery stays in this tab only.',
        };
      });
    },
    [update],
  );

  useEffect(() => {
    const controller = new AbortController();
    const request = ++imageRequest.current;
    (async () => {
      try {
        const response = await fetch(assetPath('assets/datasets.json'), {
          signal: controller.signal,
        });
        if (!response.ok)
          throw new Error('Bundled datasets could not be loaded.');
        const datasets = await response.json();
        if (controller.signal.aborted) return;
        update((state) => ({ ...state, datasets }));
        const { inspected, rows } = await preparedExample(
          datasets,
          controller.signal,
        );
        if (!controller.signal.aborted && request === imageRequest.current)
          replaceImage(inspected, rows);
      } catch (error) {
        if (!controller.signal.aborted && request === imageRequest.current) {
          update((state) => ({
            ...state,
            loading: false,
            loadError:
              'Unable to load the example. Open a local image to begin.',
          }));
          announce(error.message, true);
        }
      }
    })();
    return () => controller.abort();
  }, [announce, replaceImage, update]);

  async function load(
    operation,
    message,
    failurePrefix = 'Unable to open image: ',
  ) {
    const request = ++imageRequest.current;
    update((state) => ({ ...state, loading: true }));
    try {
      const result = await operation();
      if (request !== imageRequest.current) return;
      if (
        latest.current.dirty &&
        !confirm(
          'Replace the current session? Download it first. Its available local checkpoint is retained.',
        )
      )
        return;
      persistDraft();
      replaceImage(result.inspected, result.rows, result.session);
      if (result.newUpload) edit((state) => state);
      onImageOpened();
      announce(result.inspected.warning || message);
      return true;
    } catch (error) {
      if (request === imageRequest.current)
        announce(failurePrefix + error.message, true);
    } finally {
      if (request === imageRequest.current)
        update((state) => ({ ...state, loading: false }));
    }
  }

  const setField = (id, value) =>
    edit((state) => ({ ...state, form: { ...state.form, [id]: value } }));
  const selectPoint = (point) =>
    edit((state) => {
      const points =
        state.points.length === 2 ? [point] : [...state.points, point];
      return { ...state, points, form: formWithPoints(state.form, points) };
    });
  const undoPoint = () => {
    if (latest.current.points.length)
      edit((state) => {
        const points = state.points.slice(0, -1);
        return { ...state, points, form: formWithPoints(state.form, points) };
      });
  };
  const clearPoints = () => {
    if (latest.current.points.length)
      edit((state) => ({
        ...state,
        points: [],
        form: formWithPoints(state.form, []),
      }));
  };
  const applyPoints = () =>
    attempt(() => {
      const state = latest.current;
      if (!state.image) throw new Error('Open an image first.');
      const values = COORDINATES.map((id) => {
        if (state.form[id] === '')
          throw new Error('Enter all four coordinates.');
        return Number(state.form[id]);
      });
      validatePoint(values[0], values[1], state.image.raster);
      validatePoint(values[2], values[3], state.image.raster);
      const points = [values.slice(0, 2), values.slice(2)];
      distance(...points);
      edit((current) => ({
        ...current,
        points,
        form: formWithPoints(current.form, points),
      }));
    });

  const applyPixelSize = () =>
    attempt(() => {
      const state = latest.current;
      if (!state.image) throw new Error('Open an image first.');
      const entered = Number(state.form['pixel-size']),
        unit = state.form['pixel-size-unit'];
      const scale = pixelSize(entered, unit),
        id = crypto.randomUUID();
      const reference = {
        method: 'pixel_size',
        image_id: state.image.id,
        calibration_id: id,
        entered_pixel_size: entered,
        entered_unit: unit,
        um_per_px: scale,
        source: state.form['calibration-source'].trim(),
        recorded_at: new Date().toISOString(),
      };
      edit((current) => ({
        ...current,
        scale,
        calibrationId: id,
        reference,
        form: {
          ...current.form,
          'pixel-size': String(scale),
          'pixel-size-unit': 'um',
          'calibration-source': reference.source,
        },
      }));
      announce(
        'Pixel size applied. Current selection uses the new scale; saved observations retain their previous scale.',
      );
    });
  const applyReference = () =>
    attempt(() => {
      const state = latest.current;
      if (state.points.length !== 2)
        throw new Error('Select the two endpoints of a known reference first.');
      const length = distance(...state.points),
        known = Number(state.form['known-length']);
      const scale = calibration(length, known),
        id = crypto.randomUUID();
      const reference = {
        method: 'reference_line',
        image_id: state.image.id,
        calibration_id: id,
        x1_px: state.points[0][0],
        y1_px: state.points[0][1],
        x2_px: state.points[1][0],
        y2_px: state.points[1][1],
        known_length_um: known,
        reference_distance_px: length,
        um_per_px: scale,
        source: state.form['calibration-source'].trim(),
        recorded_at: new Date().toISOString(),
      };
      edit((current) => ({
        ...current,
        scale,
        calibrationId: id,
        reference,
        points: [],
        form: formWithPoints(
          {
            ...current.form,
            'pixel-size': String(scale),
            'pixel-size-unit': 'um',
          },
          [],
        ),
      }));
      announce(
        'Calibration recorded for future measurements. Earlier records retain their original scale.',
      );
    });
  const clearCalibration = () => {
    edit((state) => ({
      ...state,
      scale: null,
      calibrationId: null,
      reference: null,
      form: {
        ...state.form,
        'pixel-size': '',
        'pixel-size-unit': 'um',
        'calibration-source': '',
      },
    }));
    announce(
      'Future measurements will use pixels. Earlier records are unchanged.',
    );
  };

  const saveMeasurement = () =>
    attempt(() => {
      const state = latest.current;
      if (state.points.length !== 2)
        throw new Error('Select two endpoints first.');
      if (
        COORDINATES.some(
          (id, i) =>
            state.form[id] === '' ||
            Number(state.form[id]) !== state.points[Math.floor(i / 2)][i % 2],
        )
      )
        throw new Error(
          'Apply the edited endpoints before saving this measurement.',
        );
      if (state.rows.length >= LIMITS.rows)
        throw new Error(
          'Maximum 10000 observations per session. Export before beginning another session.',
        );
      const kind = state.form['measurement-type'],
        cell = state.form['cell-id'].trim(),
        d = distance(...state.points);
      const row = {
        measurement_id: crypto.randomUUID(),
        sample_id: state.form['sample-id'].trim(),
        image_id: state.image.id,
        cell_id: cell,
        object_type: state.image.example ? 'NUCLEUS' : 'USER_DEFINED',
        measurement_type: kind,
        x1_px: state.points[0][0],
        y1_px: state.points[0][1],
        x2_px: state.points[1][0],
        y2_px: state.points[1][1],
        distance_px: d,
        um_per_px: state.scale,
        distance_um: state.scale ? d * state.scale : null,
        calibration_id: state.calibrationId,
        calibration_reference: state.reference
          ? JSON.stringify(state.reference)
          : null,
        observed_at: new Date().toISOString(),
        origin: 'USER_OBSERVATION',
        observer: state.form.observer.trim(),
        quality: 'USER_OBSERVED_UNREVIEWED',
        notes: state.form.notes.trim(),
        source:
          state.image.source ||
          `Local file: ${state.image.name}; SHA-256: ${state.image.sha256 || state.image.encoded_sha256}`,
      };
      validateObservation(row, {
        imageId: state.image.id,
        dimensions: state.image.raster,
      });
      let nextCell = cell;
      if (kind === 'WIDTH') {
        const match = cell.match(/^(.*?)(\d+)$/);
        if (match)
          nextCell =
            match[1] +
            String(Number(match[2]) + 1).padStart(match[2].length, '0');
      }
      edit((current) => ({
        ...current,
        rows: [...current.rows, row],
        points: [],
        form: formWithPoints(
          {
            ...current.form,
            'measurement-type': kind === 'LENGTH' ? 'WIDTH' : 'LENGTH',
            'cell-id': nextCell,
          },
          [],
        ),
      }));
      announce(
        `${cell} ${kind.toLowerCase()} saved. Download a session to preserve the image and records.`,
      );
    });

  async function saveSession() {
    const state = latest.current;
    if (!state.image || state.saving) return;
    const candidate = sessionOf(state),
      revision = state.revision;
    update((current) => ({ ...current, saving: true }));
    try {
      const text = await serializeSession(candidate);
      download(text, 'peer-session-v2.json', 'application/json');
      if (latest.current.revision === revision) {
        try {
          sessionStorage.removeItem(draftKey(candidate.image));
        } catch {
          /* In-memory data and downloaded session remain. */
        }
        update((current) => ({
          ...current,
          dirty: false,
          recovery: recoveryFor(current.image),
          draftStatus:
            'Version 2 session download generated. Confirm your browser saved it; image, records and unfinished draft are included.',
        }));
      }
      announce(
        latest.current.revision === revision
          ? 'Validated version 2 session download generated.'
          : 'Session exported; newer edits remain unsaved.',
      );
    } catch (error) {
      announce('Session download failed. Keep this tab open, check available storage and download permissions, then retry. ' + error.message, true);
    } finally {
      update((current) => ({ ...current, saving: false }));
    }
  }

  const recoverDraft = () =>
    attempt(() => {
      const state = latest.current,
        checkpoint = state.recovery.pending;
      if (!checkpoint)
        throw new Error(
          'Reopen the matching image/session to recover its draft.',
        );
      const candidate = { ...checkpoint.session, image: state.image };
      validateSession(candidate, state.image.raster);
      validateDraft(checkpoint.draft, state.image.raster);
      if (
        candidate.rows.some(
          (row) => observationOrigin(row) === 'AI_PREPARED_EXAMPLE',
        ) &&
        !state.image.example
      )
        throw new Error('Example records do not match this image.');
      if (
        state.dirty &&
        !confirm(
          'Replace current in-memory edits with this validated recovery checkpoint?',
        )
      )
        return;
      edit((current) => ({
        ...current,
        rows: candidate.rows.map((row) => ({ ...row })),
        scale: candidate.scale ?? null,
        reference: candidate.reference ?? null,
        calibrationId: candidate.calibrationId ?? null,
        points: checkpoint.draft.points.map((point) => [...point]),
        form: { ...checkpoint.draft.form },
        recovery: emptyRecovery(),
      }));
      persistDraft();
      announce(
        'Recovered records, historical scales, pending endpoints and typed fields for this image.',
      );
    });
  const discardDraft = () =>
    attempt(() => {
      const state = latest.current;
      if (
        !state.image ||
        !confirm(
          'Discard the stored checkpoint for this image? Current in-memory work is kept.',
        )
      )
        return;
      sessionStorage.removeItem(draftKey(state.image));
      update((current) => ({
        ...current,
        recovery: recoveryFor(current.image),
      }));
      persistDraft();
    });

  return {
    model,
    announce,
    setField,
    selectPoint,
    undoPoint,
    clearPoints,
    applyPoints,
    applyPixelSize,
    applyReference,
    clearCalibration,
    saveMeasurement,
    saveSession,
    librarySession: () => serializeSession(sessionOf(latest.current)),
    setDisplayRecipe: (displayRecipe) => edit((state) => ({ ...state, displayRecipe })),
    recoverDraft,
    discardDraft,
    removeObservation: (id) => {
      edit((state) => ({
        ...state,
        rows: state.rows.filter((row) => row.measurement_id !== id),
      }));
      announce('Observation removed from this session.');
    },
    exportObservations: () => {
      try {
        download(
          csv(latest.current.rows, OBSERVATION_FIELDS),
          'peer-image-measurements.csv',
        );
        announce(
          'CSV exported with endpoint coordinates, source, observer, and saved units.',
        );
      } catch {
        announce('CSV download failed. Keep this tab open, check download permissions and retry.', true);
      }
    },
    openExample: () =>
      load(async () => {
        if (!latest.current.datasets)
          throw new Error('Bundled datasets are still loading.');
        return preparedExample(latest.current.datasets);
      }, 'Worked example opened.'),
    openPrepared: (id) =>
      load(async () => {
        const specimen = preparedSpecimen(id);
        if (!specimen) throw new Error('This prepared slide is unavailable.');
        const response = await fetch(assetPath(specimen.path));
        if (!response.ok) throw new Error('Could not load the prepared image.');
        const jpeg = new Blob([await response.blob()], { type: 'image/jpeg' });
        const inspected = await inspectImage({
          id,
          name: specimen.name,
          src: await readDataURL(jpeg),
          example: false,
          sha256: specimen.sha256,
        }, decodeRaster);
        return { inspected, rows: [], session: preparedCalibration(specimen) };
      }, 'Prepared specimen opened.'),
    openImage: (file, sourceNote) =>
      load(async () => {
        if (!['image/png', 'image/jpeg'].includes(file.type))
          throw new Error('Choose a PNG or JPEG image. Convert a copy and keep the original for reference.');
        if (file.size > LIMITS.uploadBytes)
          throw new Error('Choose an image no larger than 20 MB. Try a cropped copy and verify its scale.');
        const inspected = await inspectImage(
          {
            id: 'local-pending',
            name: file.name,
            src: await readDataURL(file),
            example: false,
            ...(sourceNote ? { source: String(sourceNote).slice(0, 900) } : {}),
          },
          decodeRaster,
        );
        inspected.image.id =
          'local_' + inspected.image.encoded_sha256.slice(0, 16);
        inspected.image.sha256 = inspected.image.encoded_sha256;
        return { inspected, rows: [], newUpload: true };
      }, 'Local image opened. Image-specific fields reset; your observer ID is retained.'),
    importSession: (file) =>
      load(
        async () => {
          assertSessionSize(file.size);
          const opened = await openSession(await file.text(), decodeRaster);
          return {
            inspected: opened,
            rows: opened.session.rows,
            session: opened.session,
          };
        },
        'Session restored after metadata, calibration and image-content checks.',
        'Unable to restore session: ',
      ),
  };
}
