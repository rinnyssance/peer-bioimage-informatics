import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { download } from "../browser-io.js";
import {
  getSpecimen,
  listSpecimens,
  removeSpecimen,
  saveSpecimen,
} from "../specimen-library.js";
import { LabDialog } from "./LabUI.jsx";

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

export default function SpecimenLibrary({ active, saving, onClose, wb }) {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(null);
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
  return (
    <>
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
              <img src={item.thumbnail} alt="" width="160" height="112" />
              <h2>{item.name}</h2>
              <p>
                {item.collection || "Unfiled"} · {item.measurements}{" "}
                observations
              </p>
              {item.tags.length > 0 && <p>{item.tags.join(", ")}</p>}
              {item.notes && <p>{item.notes}</p>}
              <div className="button-row">
                <button
                  disabled={busy}
                  onClick={() =>
                    useSaved(item, async (session) => {
                      if (await wb.importSession(session)) setOpened(item);
                    })
                  }
                >
                  Open specimen
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    useSaved(item, (session) =>
                      download(
                        session,
                        "peer-session-v2.json",
                        "application/json",
                      ),
                    )
                  }
                >
                  Export session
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
