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
  const [sample, setSample] = useState(() =>
    Math.max(0, (run?.frames?.length || 1) - 1),
  );
  const [selected, setSelected] = useState(0);
  const frame = run?.frames?.[sample];
  const frameSource =
    frame?.source_png || frame?.original_png || run?.source?.original_encoded;
  const cells = frame?.result?.cells || run?.result?.cells || [];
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
            className="library-asset-preview"
            src={url}
            controls
            playsInline
            preload="metadata"
          />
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
  const ratio = Math.min(
    160 / bitmap.naturalWidth,
    112 / bitmap.naturalHeight,
    1,
  );
  canvas.width = Math.max(1, Math.round(bitmap.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(bitmap.naturalHeight * ratio));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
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
  const image = wb.model.image;
  const current = opened?.sourceHash === image?.encoded_sha256 ? opened : null;

  useEffect(() => {
    if (!active) return;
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
      setAsset({ item, blob });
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
      {asset && (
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
            <article key={item.id} className="panel">
              {item.thumbnail && (
                <img src={item.thumbnail} alt="" width="160" height="112" />
              )}
              <h2>{item.name}</h2>
              <p>
                {item.collection || "Unfiled"} ·{" "}
                {item.kind
                  ? item.kind.replaceAll("-", " ")
                  : `${item.measurements} observations`}
              </p>
              {item.tags.length > 0 && <p>{item.tags.join(", ")}</p>}
              {item.notes && <p>{item.notes}</p>}
              <div className="button-row">
                {(!item.kind || item.kind === "capture") && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      useSaved(item, (blob) => previewItem(item, blob))
                    }
                  >
                    Preview image
                  </button>
                )}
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
                    useSaved(item, (session) => openItem(item, session))
                  }
                >
                  {item.kind === "sketch"
                    ? "Open sketch"
                    : item.kind === "recording"
                      ? "Play recording"
                      : item.kind?.endsWith("segmentation") ||
                          item.kind === "tracking"
                        ? "Open analysis"
                        : "Open specimen"}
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
