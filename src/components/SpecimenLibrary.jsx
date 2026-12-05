import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { download } from "../browser-io.js";
import {
  getSpecimen,
  listSpecimens,
  removeSpecimen,
  renameSpecimen,
  saveSpecimen,
} from "../specimen-library.js";
import { LabDialog, CandidateAnalysis, CandidateTable } from "./LabUI.jsx";
import { Icon } from "./InterfaceElements.jsx";
import { useObjectURL } from "../hooks/useLiveLab.js";
import { instanceCSV } from "../live-segmentation.js";
import { imageBytes } from "../session.js";

function ImagePreview({ item, blob, onClose }) {
  const url = useObjectURL(blob);
  const [dimensions, setDimensions] = useState(null);
  const [error, setError] = useState(false);
  return (
    <LabDialog title="Image preview" open onClose={onClose}>
      <p>
        {item.name}
        {dimensions && ` · ${dimensions}`}
      </p>
      {url && (
        <img
          className="library-image-preview"
          src={url}
          alt={item.name}
          onLoad={({ currentTarget }) =>
            setDimensions(
              `${currentTarget.naturalWidth} × ${currentTarget.naturalHeight} px`,
            )
          }
          onError={() => setError(true)}
        />
      )}
      {error && <p role="alert">The browser could not read the saved image.</p>}
    </LabDialog>
  );
}

function SavedAsset({ asset, onClose, onUseRecording }) {
  const { item, blob, run } = asset;
  const url = useObjectURL(item.kind === "recording" ? blob : null);
  const player = useRef(null);
  const [playbackError, setPlaybackError] = useState(false);
  const [sample, setSample] = useState(() =>
    Math.max(0, (run?.frames?.length || 1) - 1),
  );
  const [selected, setSelected] = useState(0);
  const frame = run?.frames?.[sample];
  const frameSource =
    frame?.source_png || frame?.original_png || run?.source?.original_encoded;
  const cells = frame?.result?.cells || run?.result?.cells || [];
  useEffect(() => {
    const video = player.current;
    return () => video?.pause();
  }, [url]);
  return (
    <LabDialog
      title={item.kind === "recording" ? "Saved recording" : "Saved analysis"}
      open
      onClose={onClose}
    >
      <p>{item.name}</p>
      {url && (
        <>
          <video
            ref={player}
            className="library-asset-preview"
            src={url}
            controls
            autoPlay
            playsInline
            preload="metadata"
            aria-label={item.name}
            onError={() => setPlaybackError(true)}
          />
          {playbackError && (
            <p role="alert">
              This browser could not play the saved recording. You can download
              it from the card’s menu.
            </p>
          )}
          <button
            onClick={() =>
              onUseRecording(
                new File([blob], item.name, { type: blob.type }),
                item.metadata,
              )
            }
          >
            Analyze in Live Lab
          </button>
        </>
      )}
      {frameSource && (
        <img
          className="library-asset-preview"
          src={frameSource}
          alt="Original analyzed image"
        />
      )}
      {run?.frames?.length > 0 && (
        <label>
          Analyzed sample
          <select
            value={sample}
            onChange={(event) => {
              setSample(Number(event.target.value));
              setSelected(0);
            }}
          >
            {run.frames.map((value, index) => (
              <option value={index} key={index}>
                Sample {value.sample ?? index + 1}
              </option>
            ))}
          </select>
        </label>
      )}
      {run && (
        <>
          <p className="fine">
            {item.metadata?.engine} · {item.metadata?.observations ?? 0} saved
            rows or candidates
          </p>
          {frame?.result?.failed && <p>{frame.result.error}</p>}
          {cells.length > 0 && (
            <>
              <CandidateAnalysis
                cells={cells}
                selected={selected}
                onSelect={setSelected}
                calibrated={Boolean(run.calibration)}
              />
              <CandidateTable
                cells={cells}
                selected={selected}
                onSelect={setSelected}
              />
            </>
          )}
          {run.format === "peer-live-instances-v1" && (
            <button
              onClick={() =>
                download(instanceCSV(run.rows), "peer-live-candidates.csv")
              }
            >
              Download candidate CSV
            </button>
          )}
        </>
      )}
    </LabDialog>
  );
}

function thumbnail(bitmap) {
  const canvas = document.createElement("canvas");
  const width = bitmap.videoWidth ?? bitmap.naturalWidth ?? bitmap.width;
  const height = bitmap.videoHeight ?? bitmap.naturalHeight ?? bitmap.height;
  const ratio = Math.min(360 / width, 240 / height, 1);
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

async function recordingThumbnail(blob, signal) {
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  const url = URL.createObjectURL(blob);
  let timeout;
  try {
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = reject;
      signal.addEventListener("abort", reject, { once: true });
      timeout = setTimeout(reject, 6000);
      video.src = url;
    });
    return thumbnail(video);
  } finally {
    clearTimeout(timeout);
    video.onloadeddata = video.onerror = null;
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

function LibraryMediaTile({ item, active, disabled, onPreview }) {
  const tile = useRef(null);
  const [generated, setGenerated] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const source = item.thumbnail || generated;
  const isRecording = item.kind === "recording";
  useEffect(() => {
    if (!active || source || unavailable || !item.kind) return;
    const controller = new AbortController();
    const { signal } = controller;
    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        try {
          const blob = await getSpecimen(item.id);
          if (signal.aborted) return;
          if (isRecording) {
            const frame = await recordingThumbnail(blob, signal);
            if (!signal.aborted) setGenerated(frame);
          } else {
            const bitmap = await createImageBitmap(blob);
            try {
              if (!signal.aborted) setGenerated(thumbnail(bitmap));
            } finally {
              bitmap.close();
            }
          }
        } catch {
          if (!signal.aborted) setUnavailable(true);
        }
      },
      { rootMargin: "100px" },
    );
    observer.observe(tile.current);
    return () => {
      controller.abort();
      observer.disconnect();
    };
  }, [active, source, unavailable, item.id, item.kind, isRecording]);
  return (
    <button
      ref={tile}
      className="library-image-tile"
      aria-label={isRecording ? "Play recording" : "Preview image"}
      disabled={disabled}
      onClick={onPreview}
    >
      {source ? (
        <img src={source} alt={`Thumbnail of ${item.name}`} loading="lazy" />
      ) : !isRecording ? (
        <span>{unavailable ? "Open image preview" : "Preview image"}</span>
      ) : null}
      {isRecording && (
        <span className="library-play-badge" aria-hidden="true">
          <Icon name="play" size={16} />
        </span>
      )}
    </button>
  );
}

export default function SpecimenLibrary({
  active,
  saving,
  onClose,
  wb,
  onUseRecording,
  onOpenSketch,
}) {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(null);
  const [asset, setAsset] = useState(null);
  const [preview, setPreview] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [replaceSaved, setReplaceSaved] = useState(false);
  const form = useRef(null);
  const libraryVisible = useRef(active);
  libraryVisible.current = active;
  const image = wb.model.image;
  const current = opened?.sourceHash === image?.encoded_sha256 ? opened : null;

  useEffect(() => {
    if (!active) {
      setAsset(null);
      return;
    }
    let cancelled = false;
    listSpecimens().then(
      (entries) => {
        if (!cancelled) setItems(entries);
      },
      (failure) => {
        if (!cancelled) setError(failure.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [active]);

  useEffect(() => {
    if (saving) {
      form.current?.reset();
      setReplaceSaved(false);
      setError("");
    }
  }, [saving]);

  async function perform(operation) {
    setBusy(true);
    setError("");
    try {
      await operation();
    } catch (failure) {
      setError(failure?.message || "Could not access local specimen storage.");
    } finally {
      setBusy(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = fields.get("name").trim();
    if (!name) {
      setError("Enter a specimen name.");
      return;
    }
    await perform(async () => {
      const summary = {
        id: current && replaceSaved ? current.id : crypto.randomUUID(),
        name,
        collection: fields.get("collection").trim(),
        tags: fields
          .get("tags")
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        notes: fields.get("notes").trim(),
        thumbnail: thumbnail(wb.model.bitmap),
        updatedAt: new Date().toISOString(),
        measurements: wb.model.rows.length,
        sourceHash: image.encoded_sha256,
      };
      const session = new Blob([await wb.librarySession()], {
        type: "application/json",
      });
      await saveSpecimen(summary, session);
      setOpened(summary);
      wb.announce("Specimen saved to this browser's Library.");
      onClose();
    });
  }

  function useSaved(item, action) {
    return perform(async () => {
      const session = await getSpecimen(item.id);
      if (!session)
        throw new Error("The saved specimen is no longer available.");
      await action(session);
    });
  }

  const matches = items.filter((item) =>
    [item.name, item.collection, item.notes, ...item.tags]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function openItem(item, blob) {
    if (!item.kind)
      return wb.importSession(blob).then((reopened) => {
        if (reopened) setOpened(item);
      });
    if (item.kind === "sketch") return onOpenSketch(blob);
    if (item.kind === "capture") {
      return wb.openImage(
        new File([blob], item.name, { type: blob.type }),
        JSON.stringify(item.metadata),
      );
    }
    if (item.kind === "recording") {
      if (libraryVisible.current) setAsset({ item, blob });
      return;
    }
    return blob
      .text()
      .then((data) => setAsset({ item, blob, run: JSON.parse(data) }));
  }
  async function previewItem(item, blob) {
    if (item.kind === "capture") {
      setPreview({ item, blob });
      return;
    }
    const { image } = JSON.parse(await blob.text());
    const type = image.src.startsWith("data:image/png;")
      ? "image/png"
      : "image/jpeg";
    setPreview({ item, blob: new Blob([imageBytes(image.src)], { type }) });
  }
  function rename(event) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    return perform(async () => {
      const updated = await renameSpecimen(renaming.id, name);
      if (opened?.id === updated.id) setOpened(updated);
      setItems(await listSpecimens());
      setRenaming(null);
    });
  }
  return (
    <>
      {preview && (
        <ImagePreview
          item={preview.item}
          blob={preview.blob}
          onClose={() => setPreview(null)}
        />
      )}
      {renaming && (
        <LabDialog
          title="Rename Library entry"
          open
          onClose={() => setRenaming(null)}
        >
          <form onSubmit={rename}>
            <label>
              Name
              <input
                name="name"
                required
                maxLength={120}
                defaultValue={renaming.name}
                autoFocus
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              Save name
            </button>
          </form>
        </LabDialog>
      )}
      {active && asset && (
        <SavedAsset
          key={asset.item.id}
          asset={asset}
          onClose={() => setAsset(null)}
          onUseRecording={(file, metadata) => {
            setAsset(null);
            onUseRecording(file, metadata);
          }}
        />
      )}
      <LabDialog
        title="Save specimen to Library"
        open={saving}
        onClose={onClose}
      >
        <form ref={form} onSubmit={save}>
          <div key={current?.id || image?.id}>
            <label>
              Name
              <input
                name="name"
                maxLength={120}
                required
                defaultValue={current?.name || image?.name?.slice(0, 120) || ""}
              />
            </label>
            <label>
              Collection
              <input
                name="collection"
                maxLength={80}
                defaultValue={current?.collection || ""}
              />
            </label>
            <label>
              Tags (comma separated)
              <input
                name="tags"
                maxLength={240}
                defaultValue={current?.tags.join(", ") || ""}
              />
            </label>
            <label>
              Notes
              <textarea
                name="notes"
                maxLength={2000}
                rows={3}
                defaultValue={current?.notes || ""}
              />
            </label>
          </div>
          {current && (
            <label>
              <input
                type="checkbox"
                checked={replaceSaved}
                onChange={(event) => setReplaceSaved(event.target.checked)}
              />{" "}
              Update “{current.name}”
            </label>
          )}
          <button className="primary" disabled={busy || !image}>
            Save specimen
          </button>
          {saving && error && <p role="alert">{error}</p>}
        </form>
      </LabDialog>
      <section className="view library-local" hidden={!active}>
        <div className="library-heading">
          <h1>Library</h1>
          <Link className="button" to="/measurements">
            Dataset analysis
          </Link>
          <label>
            Search saved specimens
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
        <p className="fine">
          Saved in this browser. Export session files for portable backups.
        </p>
        {active && error && <p role="alert">{error}</p>}
        <div className="library-cards">
          {matches.map((item) => (
            <article key={item.id} className="panel library-card">
              {(!item.kind ||
                item.kind === "capture" ||
                item.kind === "recording") && (
                <LibraryMediaTile
                  item={item}
                  active={active}
                  disabled={busy}
                  onPreview={() =>
                    useSaved(item, (blob) =>
                      item.kind === "recording"
                        ? openItem(item, blob)
                        : previewItem(item, blob),
                    )
                  }
                />
              )}
              <h2>{item.name}</h2>
              <p className="fine">
                {item.collection && `${item.collection} · `}
                {item.kind
                  ? item.kind.replaceAll("-", " ")
                  : `${item.measurements} observations`}
              </p>
              {!item.kind && item.tags.length > 0 && (
                <p>{item.tags.join(", ")}</p>
              )}
              {item.notes && <p>{item.notes}</p>}
              <div className="library-card-actions">
                {item.kind !== "recording" && (
                  <button
                    className="library-open"
                    disabled={busy}
                    onClick={() =>
                      useSaved(item, (session) => openItem(item, session))
                    }
                  >
                    {item.kind === "sketch"
                      ? "Open sketch"
                      : item.kind?.endsWith("segmentation") ||
                          item.kind === "tracking"
                        ? "Open analysis"
                        : "Open specimen"}
                  </button>
                )}
                <details className="library-more" name="library-actions">
                  <summary aria-label={`More actions for ${item.name}`}>
                    <span aria-hidden="true">⋯</span>
                  </summary>
                  <div
                    className="library-more-actions"
                    onClick={(event) => {
                      if (!event.target.closest("button")) return;
                      const details = event.currentTarget.parentElement;
                      details.open = false;
                      details.querySelector("summary").focus();
                    }}
                  >
                    <button
                      disabled={busy}
                      onClick={() => {
                        setError("");
                        setRenaming(item);
                      }}
                    >
                      Rename
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        useSaved(item, (session) =>
                          download(
                            session,
                            item.kind === "capture" || item.kind === "recording"
                              ? item.filename || item.name
                              : item.kind
                                ? `peer-${item.kind}-${item.id}.json`
                                : "peer-session-v2.json",
                            session.type,
                          ),
                        )
                      }
                    >
                      {item.kind ? "Download" : "Export session"}
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Remove this saved specimen from the Library?",
                          )
                        ) {
                          perform(async () => {
                            await removeSpecimen(item.id);
                            if (opened?.id === item.id) setOpened(null);
                            setItems(await listSpecimens());
                          });
                        }
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </details>
              </div>
            </article>
          ))}
        </div>
        {!matches.length && (
          <p>
            {query
              ? "No specimens match your search."
              : "Save an open image and its observations from Workspace."}
          </p>
        )}
      </section>
    </>
  );
}
