import { LIMITS } from './session-limits.js';
import { validatePoint } from './core.js';

export const FORM_IDS = Object.freeze([
  'sample-id', 'cell-id', 'measurement-type', 'observer', 'notes',
  'x1', 'y1', 'x2', 'y2', 'pixel-size', 'pixel-size-unit', 'calibration-source', 'known-length',
]);
const PREFIX = 'peer-draft-v1:';

export function imageFormDefaults({ example = false, observer = '' } = {}) {
  return {
    'sample-id': example ? 'examplehuman_D03f00' : 'sample_01',
    'cell-id': example ? 'N06' : 'N01',
    'measurement-type': 'LENGTH', observer, notes: '',
    x1: '', y1: '', x2: '', y2: '',
    'pixel-size': '', 'pixel-size-unit': 'um', 'calibration-source': '', 'known-length': '',
  };
}

export function validateDraft(draft, dimensions) {
  if (!draft || !Array.isArray(draft.points) || draft.points.length > 2 || !draft.form || typeof draft.form !== 'object') {
    throw new Error('Invalid unfinished observation draft.');
  }
  for (const point of draft.points) {
    if (!Array.isArray(point) || point.length !== 2) throw new Error('Invalid draft endpoint.');
    validatePoint(...point, dimensions);
  }
  for (const key of FORM_IDS) {
    if (typeof draft.form[key] !== 'string' || draft.form[key].length > 10000) throw new Error('Draft fields must be bounded text.');
  }
  if (!['LENGTH', 'WIDTH'].includes(draft.form['measurement-type']) || !['um', 'nm'].includes(draft.form['pixel-size-unit'])) {
    throw new Error('Unknown draft measurement type or units.');
  }
  return draft;
}

export function draftKey(image) {
  return PREFIX + encodeURIComponent(image.id) + ':' + image.raster.sha256;
}

export function createCheckpoint(session, draft) {
  validateDraft(draft, session.image.raster);
  const { src, ...imageMetadata } = session.image;
  // Image pixels/encoded files are never autosaved to browser storage.
  return { version: 1, updated_at: new Date().toISOString(), session: { ...session, image: imageMetadata }, draft };
}

export function writeCheckpoint(storage, session, draft) {
  const checkpoint = createCheckpoint(session, draft);
  const text = JSON.stringify(checkpoint);
  if (new TextEncoder().encode(text).byteLength > LIMITS.draftBytes) {
    throw new Error('Draft exceeds the 2 MB local recovery budget. Download a session; previous recovery data is unchanged.');
  }
  try { storage.setItem(draftKey(session.image), text); }
  catch { throw new Error('This tab could not save its recovery checkpoint. Download a session; previous recovery data is unchanged.'); }
  return checkpoint;
}

export function readCheckpoint(storage, image) {
  const text = storage.getItem(draftKey(image));
  if (!text) return null;
  if (new TextEncoder().encode(text).byteLength > LIMITS.draftBytes) throw new Error('Stored draft exceeds the local recovery limit.');
  let checkpoint;
  try { checkpoint = JSON.parse(text); } catch { throw new Error('Stored recovery checkpoint is invalid JSON.'); }
  if (checkpoint.version !== 1 || checkpoint.session?.image?.id !== image.id ||
      checkpoint.session?.image?.raster?.sha256 !== image.raster.sha256 || 'src' in checkpoint.session.image) {
    throw new Error('Draft does not match the reopened image.');
  }
  validateDraft(checkpoint.draft, image.raster);
  return checkpoint;
}

export function recoveryLabels(storage) {
  const result = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(PREFIX)) continue;
    try {
      const entry = JSON.parse(storage.getItem(key));
      if (entry.version === 1 && entry.session?.image?.name) result.push(entry.session.image.name);
    } catch { /* Leave corrupt entries untouched for explicit recovery/discard. */ }
  }
  return result;
}
