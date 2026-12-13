import {
  into,
  CandidateTable,
  CandidateAnalysis,
  RegionInspector,
} from "./LabUI.jsx";
import { BROWSER_ENGINE, segmentBrowser } from "../browser-segmentation.js";
import { saveLibraryAsset } from "../specimen-library.js";
import { imageBytes } from "../session.js";
import { fittedPoint } from "../live-segmentation.js";
import React, { useEffect, useRef, useState } from "react";
import { download, readDataURL, assetPath } from "../browser-io.js";
import { useObjectURL } from "../hooks/useLiveLab.js";
import { RELEASE_VERSION, supportsLocalEngine } from "../runtime-mode.js";
import { LIVE_ENGINE } from "../live-segmentation.js";
import { preparedSpecimen } from "../prepared-specimens.js";

export const BOUNDARY_BUILD = `peer-v${RELEASE_VERSION}`;
const API = "http://127.0.0.1:4174";
const presets = {
  interiors: {
    preset: "interiors",
    channel: "red",
    sigma: 0.8,
    gamma: 1,
    threshold: -1,
    min_area: 40,
    max_area: 10000,
    seed_distance: 8,
    close_radius: 0,
    exclude_border: true,
  },
  bright: {
    preset: "bright",
    channel: "gray",
    sigma: 1,
    gamma: 0.4,
    threshold: -1,
    min_area: 80,
    max_area: 30000,
    seed_distance: 12,
    close_radius: 0,
    exclude_border: true,
  },
};
presets.dark = { ...presets.bright, preset: "dark", gamma: 1 };
const hash = async (blob) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
function decodeLabels(result) {
  const labels = new Uint16Array(result.width * result.height);
  let position = 0;
  for (const [value, count] of result.labels_rle) {
    if (
      !Number.isInteger(count) ||
      count < 1 ||
      position + count > labels.length
    )
      throw new Error("Invalid mask response");
    labels.fill(value, position, position + count);
    position += count;
  }
  if (position !== labels.length)
    throw new Error("Incomplete instance mask response");
  return labels;
}
export default function CellSegmentation({
  active,
  still,
  slots = {},
  onInspect,
  workspaceImage,
  workspaceCalibration,
  idPrefix = "",
}) {
  const local = supportsLocalEngine(window.location);
  const prepared = preparedSpecimen(workspaceImage?.id);
  const [source, setSource] = useState(() =>
      workspaceImage
        ? {
            blob: new Blob([imageBytes(workspaceImage.src)], {
              type: workspaceImage.src.startsWith("data:image/png;")
                ? "image/png"
                : "image/jpeg",
            }),
            name: workspaceImage.name,
            metadata: {
              image_id: workspaceImage.id,
              attribution: workspaceImage.source ?? null,
              input: "original",
            },
          }
        : null,
    ),
    [parameters, setParameters] = useState(() => ({
      ...(presets[prepared?.analysisPreset] || presets.interiors),
    })),
    [result, setResult] = useState(null),
    [view, setView] = useState("overlay"),
    [opacity, setOpacity] = useState(0.8),
    [selected, setSelected] = useState(0),
    [showLabels, setShowLabels] = useState(false),
    [health, setHealth] = useState("Not checked"),
    [status, setStatus] = useState("idle"),
    [error, setError] = useState("");
  const [libraryStatus, setLibraryStatus] = useState("");
  const [scale, setScale] = useState(""),
    [reference, setReference] = useState("");
  const canvas = useRef(null),
    generation = useRef(0),
    abort = useRef(null),
    labels = useRef(null),
    saved = useRef(null);
  const sourceURL = useObjectURL(source?.blob);
  useEffect(
    () => () => {
      generation.current++;
      abort.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (!active) {
      generation.current++;
      abort.current?.abort();
      setStatus("idle");
    }
  }, [active]);
  async function check() {
    if (!local) return;
    try {
      const response = await fetch(API + "/health", {
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) throw Error("API rejected this origin");
      const h = await response.json();
      setHealth(h.engine);
    } catch {
      setHealth("Offline — start local_engine/server.py on 127.0.0.1:4174");
    }
  }
  async function choose(blob, name, metadata = {}, preset) {
    if (!blob) return;
    if (
      result &&
      !window.confirm(
        "Replace the current segmentation? Export the result first if you need to retain it.",
      )
    )
      return;
    generation.current++;
    abort.current?.abort();
    setError("");
    setResult(null);
    setLibraryStatus("");
    labels.current = null;
    saved.current = null;
    setSelected(0);
    setStatus("idle");
    setSource({ blob, name, metadata });
    if (preset) setParameters({ ...preset });
  }
  async function example() {
    try {
      const response = await fetch(assetPath("assets/gowt1-frame002.png"));
      if (!response.ok)
        throw Error("Could not load the credited microscopy example.");
      const m = await (
        await fetch(assetPath("assets/gowt1-attribution.json"))
      ).json();
      await choose(
        await response.blob(),
        "CTC GOWT1 sequence01 t002 — fluorescent nuclei",
        m,
        { ...presets.bright, threshold: 0.3 },
      );
    } catch (e) {
      setError(e.message);
    }
  }
  async function run() {
    if (!source || status === "processing") return;
    const token = ++generation.current;
    abort.current?.abort();
    abort.current = new AbortController();
    setStatus("processing");
    setError("");
    const timeout = setTimeout(() => abort.current?.abort(), 90000);
    try {
      // Process the selected immutable blob, independent of preview URL effects.
      const originalEncoded = await readDataURL(source.blob);
      if (token !== generation.current) return;
      const image = new Image();
      image.src = originalEncoded;
      await image.decode();
      if (
        image.naturalWidth * image.naturalHeight > 4000000 ||
        Math.max(image.naturalWidth, image.naturalHeight) > 4096
      )
        throw Error(
          "Still segmentation accepts at most 4 MP / 4096 per side. Original was not resized or changed.",
        );
      const input = document.createElement("canvas");
      input.width = image.naturalWidth;
      input.height = image.naturalHeight;
      input.getContext("2d").drawImage(image, 0, 0);
      const imagePNG = input.toDataURL("image/png");

      let calibration = null;
      if (workspaceImage) {
        calibration = workspaceCalibration ?? null;
      } else if (scale !== "") {
        const n = Number(scale);
        if (!Number.isFinite(n) || n <= 0 || !reference.trim())
          throw Error(
            "Calibration requires a positive µm/pixel value and source reference.",
          );
        calibration = {
          um_per_px: n,
          reference: reference.trim(),
          assigned_at: new Date().toISOString(),
          basis: "User supplied isotropic scale for this original frame",
        };
      }
      let value;
      if (local) {
        const response = await fetch(API + "/segment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: imagePNG, parameters }),
          signal: abort.current.signal,
        });
        value = await response.json();
        if (!response.ok)
          throw Error(value.error || "Segmentation request failed");
        if (value.engine !== LIVE_ENGINE) {
          throw Error(
            "Engine version mismatch. Restart the Python service using this checkout.",
          );
        }
      } else {
        const blob = new Blob([imageBytes(imagePNG)], { type: "image/png" });
        value = await segmentBrowser(input, blob, parameters, {
          diagnostics: true,
          signal: abort.current.signal,
        });
      }
      input.width = 0;
      if (token !== generation.current) return;
      labels.current = decodeLabels(value);
      const sha256 = await hash(source.blob);
      if (token !== generation.current) return;
      saved.current = {
        format: "peer-still-instances-v1",
        run_id: crypto.randomUUID(),
        processed_at: new Date().toISOString(),
        frontend_build: BOUNDARY_BUILD,
        source: {
          name: source.name,
          metadata: source.metadata,
          original_encoded: originalEncoded,
          original_sha256: sha256,
          canonical_png: imagePNG,
        },
        calibration,
        result: value,
      };
      setResult(value);
      setSelected(0);
      setView("overlay");
      setHealth(value.engine);
      setStatus("complete");
    } catch (e) {
      if (token === generation.current) {
        setError(
          e.name === "AbortError"
            ? "Processing cancelled or timed out; no result was substituted."
            : e.message.includes("fetch")
              ? "Local engine unavailable. Start Python local_engine/server.py on 127.0.0.1:4174, then retry."
              : e.message,
        );
        setStatus("error");
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  useEffect(() => {
    const c = canvas.current;
    if (!c || !sourceURL) return;
    let cancelled = false;
    (async () => {
      const img = new Image();
      img.src = sourceURL;
      await img.decode();
      if (cancelled) return;
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, c.width, c.height);
      let base = img;
      if (result && ["preprocessed", "threshold", "masks"].includes(view)) {
        base = new Image();
        base.src = result.images[view];
        await base.decode();
        if (cancelled) return;
      }
      if (view === "boundaries" && result) {
        ctx.fillStyle = "#10252c";
        ctx.fillRect(0, 0, c.width, c.height);
      } else ctx.drawImage(base, 0, 0);
      if (result && ["overlay", "boundaries"].includes(view)) {
        const overlay = new Image();
        overlay.src = result.images.boundaries;
        await overlay.decode();
        if (cancelled) return;
        ctx.globalAlpha = opacity;
        ctx.drawImage(overlay, 0, 0);
        ctx.globalAlpha = 1;
      }
      if (result && ["overlay", "boundaries", "masks"].includes(view)) {
        if (selected && labels.current) {
          const pixels = ctx.getImageData(0, 0, c.width, c.height);
          for (let y = 1; y < c.height - 1; y++)
            for (let x = 1; x < c.width - 1; x++) {
              const i = y * c.width + x;
              if (
                labels.current[i] === selected &&
                [i - 1, i + 1, i - c.width, i + c.width].some(
                  (j) => labels.current[j] !== selected,
                )
              ) {
                pixels.data.set([255, 190, 70, 255], i * 4);
              }
            }
          ctx.putImageData(pixels, 0, 0);
        }
        ctx.font = `${Math.max(10, c.width / 70)}px monospace`;
        ctx.lineWidth = 3;
        for (const cell of showLabels ? result.cells : []) {
          ctx.strokeStyle = "#10252c";
          ctx.fillStyle = cell.id === selected ? "#ffd166" : "#ffffff";
          ctx.strokeText(String(cell.id), cell.x_px, cell.y_px);
          ctx.fillText(String(cell.id), cell.x_px, cell.y_px);
        }
      }
    })().catch((e) => {
      if (!cancelled) setError("Preview rendering failed: " + e.message);
    });
    return () => {
      cancelled = true;
    };
  }, [sourceURL, result, view, opacity, selected, showLabels]);
  function exportCSV() {
    const c = saved.current.calibration;
    const fields = [
      "run_id",
      "cell_id",
      "target",
      "x_px",
      "y_px",
      "mask_area_px2",
      "um_per_px",
      "mask_area_um2",
      "review",
      "source_sha256",
    ];
    const quote = (v) => '"' + String(v ?? "").replaceAll('"', '""') + '"';
    download(
      [
        fields.join(","),
        ...result.cells.map((o) =>
          [
            saved.current.run_id,
            o.id,
            result.target,
            o.x_px,
            o.y_px,
            o.area_px2,
            c?.um_per_px,
            c ? o.area_px2 * c.um_per_px ** 2 : null,
            o.review.join("; "),
            result.source_sha256,
          ]
            .map(quote)
            .join(","),
        ),
      ].join("\r\n"),
      "peer-cell-candidates.csv",
    );
  }
  const cell = result?.cells.find((c) => c.id === selected),
    busy = status === "processing";
  return (
    <section
      className="panel cell-segmentation"
      aria-labelledby={idPrefix + "seg-heading"}
    >
      {slots.viewport &&
        !source &&
        into(
          <div className="lab-empty" hidden={!slots.visible}>
            <strong>Open a snapshot</strong>
            <span>
              Choose a capture, a local image or the credited example in
              Controls.
            </span>
          </div>,
          slots.viewport,
        )}
      <div className="section-heading">
        <h2 id={idPrefix + "seg-heading"}>Still-frame cell segmentation</h2>
        {!local && (
          <p className="fine" id={idPrefix + "seg-browser-engine"}>
            OpenCV.js processes images in this browser.
          </p>
        )}
        <span id={idPrefix + "seg-status"} className="badge" role="status">
          {status.toUpperCase()}
        </span>
      </div>
      <p>
        Local scikit-image watershed proposes separate cell interiors or nuclei,
        depending on the preset. These are unvalidated instances. A nucleus mask
        is not a whole-cell boundary. This engine does not establish specimen
        identity.
      </p>
      <div className="button-row" hidden={Boolean(workspaceImage)}>
        <button
          id={idPrefix + "seg-use-still"}
          disabled={!still || busy}
          onClick={() =>
            choose(still.blob, "Latest microscope capture", still.metadata)
          }
        >
          Use latest captured frame
        </button>
        <button id={idPrefix + "seg-example"} disabled={busy} onClick={example}>
          Load credited microscopy example
        </button>
        <label className="button">
          Open still image
          <input
            id={idPrefix + "seg-file"}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f && f.size > 20000000) setError("Input exceeds 20 MB");
              else if (f)
                choose(f, f.name, {
                  origin: "User-supplied local image; acquisition time unknown",
                });
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <p className="fine" id={idPrefix + "seg-source"}>
        {source
          ? source.name
          : "No segmentation source selected. Capture a frame or open an image."}{" "}
      </p>
      <div className="button-row" hidden={!local}>
        <button id={idPrefix + "seg-health"} onClick={check}>
          Check local engine
        </button>
        <span id={idPrefix + "seg-health-status"} role="status">
          {health}
        </span>
      </div>
      <div className="tracking-fields">
        {" "}
        <label>
          Specimen feature preset
          <select
            id={idPrefix + "seg-preset"}
            disabled={busy}
            value={parameters.preset}
            onChange={(e) => setParameters({ ...presets[e.target.value] })}
          >
            <option value="interiors">
              Stained walls / light cell interiors
            </option>
            <option value="bright">Bright compact objects / nuclei</option>
            <option value="dark">Dark objects on a light background</option>
          </select>
        </label>
      </div>
      {prepared && (
        <p className="fine">
          Starting settings for this slide. Review candidate boundaries against
          the source image.
        </p>
      )}
      <details>
        <summary>Watershed parameters and physical scale</summary>
        <button disabled={busy} onClick={() => setParameters({ ...presets[parameters.preset] })}>
          Reset preset parameters
        </button>
        <p>Area limits exclude regions outside the selected range. Increasing the minimum can hide debris and small structures. Smoothing reduces noise but can soften boundaries. Closing bridges small gaps. Larger seed distances can merge close neighbors.</p>
        <p>Watershed attempts to separate touching regions. Start with the defaults and check for merged neighbors or single structures split into fragments.</p>
        <div className="tracking-fields">
          <label>
            Intensity channel
            <select
              id={idPrefix + "seg-channel"}
              disabled={busy}
              value={parameters.channel}
              onChange={(e) =>
                setParameters((p) => ({ ...p, channel: e.target.value }))
              }
            >
              {["red", "green", "blue", "gray"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          {[
            ["sigma", "Gaussian smoothing σ (px)", 0, 5, 0.1],
            [
              "gamma",
              "Gamma (boosts dim compact objects below 1)",
              0.1,
              3,
              0.1,
            ],
            ["threshold", "Normalized threshold (−1 = Otsu)", -1, 1, 0.01],
            ["min_area", "Minimum mask area (px²)", 1, 4000000, 1],
            ["max_area", "Maximum mask area (px²)", 1, 4000000, 1],
            ["seed_distance", "Compact-object seed distance (px)", 1, 100, 1],
            ["close_radius", "Closing radius (px)", 0, 5, 1],
          ].map(([key, name, min, max, step]) => (
            <label key={key}>
              {name}
              <input
                id={`${idPrefix}seg-${key}`}
                type="number"
                min={min}
                max={max}
                step={step}
                value={parameters[key]}
                disabled={busy}
                onChange={(e) =>
                  setParameters((p) => ({
                    ...p,
                    [key]: Number(e.target.value),
                  }))
                }
              />
            </label>
          ))}
          <label>
            <input
              id={idPrefix + "seg-exclude-border"}
              type="checkbox"
              checked={parameters.exclude_border}
              disabled={busy}
              onChange={(e) =>
                setParameters((p) => ({
                  ...p,
                  exclude_border: e.target.checked,
                }))
              }
            />{" "}
            Exclude border-connected foreground
          </label>
        </div>
        <p className="fine">
          The wall preset seeds each enclosed light chamber once; it cannot
          recover a missing wall or infer unseen cell membranes. The
          compact-object preset uses distance maxima to propose splits.
          Parameters are preserved with each run; rerun after edits. Overlay
          opacity is display only.
        </p>
      </details>
      <div className="button-row">
        <button
          id={idPrefix + "seg-run"}
          className="primary"
          disabled={!sourceURL || busy}
          onClick={run}
        >
          {busy ? "Segmenting locally…" : "Segment still frame"}
        </button>
        <button
          id={idPrefix + "seg-cancel"}
          disabled={!busy}
          onClick={() => {
            generation.current++;
            abort.current?.abort();
            setStatus("idle");
          }}
        >
          Cancel segmentation
        </button>
        {into(
          <div hidden={slots.visible === false}>
            {" "}
            <button
              disabled={!result || busy || libraryStatus === "Saving…"}
              onClick={async () => {
                const bundle = saved.current;
                setLibraryStatus("Saving…");
                try {
                  await saveLibraryAsset({
                    id: bundle.run_id,
                    kind: "still-segmentation",
                    name: "Segmentation · " + bundle.source.name,
                    blob: new Blob([JSON.stringify(bundle)], {
                      type: "application/json",
                    }),
                    metadata: {
                      engine: bundle.result.engine,
                      observations: bundle.result.count,
                    },
                  });
                  setLibraryStatus("Saved to Library");
                } catch (error) {
                  setLibraryStatus(error.message);
                }
              }}
            >
              Save run to Library
            </button>
            {libraryStatus && <p role="status">{libraryStatus}</p>}
            <button
              id={idPrefix + "seg-export"}
              disabled={!result || busy}
              onClick={() =>
                download(
                  JSON.stringify(saved.current),
                  `peer-instances-${saved.current.run_id}.json`,
                  "application/json",
                )
              }
            >
              Export originals + masks + provenance
            </button>
            <button
              id={idPrefix + "seg-csv"}
              disabled={!result || busy}
              onClick={exportCSV}
            >
              Export cell-candidate CSV
            </button>
            <button
              id={idPrefix + "seg-mask"}
              disabled={!result || busy}
              onClick={() => {
                const a = document.createElement("a");
                a.href = result.label_mask_png;
                a.download = local
                  ? "peer-instance-labels-16bit.png"
                  : "peer-instance-labels-rgb.png";
                a.click();
              }}
            >
              Download numeric label mask
            </button>
          </div>,
          slots.exports,
        )}{" "}
      </div>
      {error && (
        <p id={idPrefix + "seg-error"} className="callout error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <>
          <p id={idPrefix + "seg-count"} className="mono" role="status">
            {result.count} candidate instances · {result.foreground_components}{" "}
            foreground components · {result.seeds} seeds ·{" "}
            {(result.foreground_fraction * 100).toFixed(1)}% foreground
          </p>
          <p className="fine">
            Target: {result.target}. IDs are unique within this run, not
            temporal identities. All candidates require manual review. Mask
            geometry is on the unchanged original pixel grid.
          </p>
          <ul id={idPrefix + "seg-warnings"}>
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </>
      )}
      {source && (
        <>
          <div className="tracking-fields">
            <label>
              Image view
              <select
                id={idPrefix + "seg-view"}
                value={view}
                onChange={(e) => setView(e.target.value)}
                disabled={!result}
              >
                {[
                  ["original", "Original"],
                  ["preprocessed", "Preprocessed"],
                  ["threshold", "Threshold / foreground"],
                  ["boundaries", "Individual boundaries"],
                  ["masks", "Instance masks"],
                  ["overlay", "Boundaries on original"],
                ].map(([v, name]) => (
                  <option key={v} value={v}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Boundary opacity · {Math.round(opacity * 100)}%
              <input
                id={idPrefix + "seg-opacity"}
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
              />
            </label>
            <label>
              Select candidate cell/region
              <select
                id={idPrefix + "seg-selected"}
                value={selected}
                disabled={!result}
                onChange={(e) => setSelected(Number(e.target.value))}
              >
                <option value="0">None selected</option>
                {result?.cells.map((c) => (
                  <option key={c.id} value={c.id}>
                    Candidate {c.id} · {c.area_px2} px²
                  </option>
                ))}
              </select>
            </label>
          </div>
          {into(
            <div className="seg-image-stage" hidden={slots.visible === false}>
              <canvas
                id={idPrefix + "seg-canvas"}
                ref={canvas}
                onClick={(e) => {
                  if (!result || !labels.current) return;
                  const q = fittedPoint(
                    e.currentTarget.getBoundingClientRect(),
                    result.width,
                    result.height,
                    e.clientX,
                    e.clientY,
                  );
                  if (q) {
                    setSelected(labels.current[q.y * result.width + q.x]);
                    onInspect?.();
                  }
                }}
                aria-label="Segmentation image. Use the candidate selector for keyboard-accessible instance selection."
              />
            </div>,
            slots.viewport,
          )}
          {cell && (
            <p id={idPrefix + "seg-cell-details"} className="callout">
              Selected candidate {cell.id} · {cell.area_px2} original px² ·
              centroid {cell.x_px.toFixed(2)}, {cell.y_px.toFixed(2)} px.{" "}
              {cell.review.join("; ")}.
            </p>
          )}
        </>
      )}
      <p className="fine">
        {local
          ? "This still is analyzed by the Python process on your computer."
          : "This still is analyzed on your device with " +
            BROWSER_ENGINE +
            "."}{" "}
        Full originals, capture metadata, parameters and optional scale are
        retained in the JSON download. Existing measurement sessions and
        tracking exports remain separate. Current form edits do not change the
        preserved result until rerun.
      </p>
      {workspaceImage && result && (
        <details>
          <summary>Candidate analytics</summary>
          <CandidateAnalysis
            cells={result.cells}
            selected={selected}
            onSelect={setSelected}
            calibrated={Boolean(saved.current?.calibration)}
          />
        </details>
      )}
      {slots.measurements &&
        into(
          <div hidden={!slots.visible}>
            <CandidateTable
              cells={result?.cells}
              selected={selected}
              onSelect={(id) => {
                setSelected(id);
                onInspect?.();
              }}
            />
          </div>,
          slots.measurements,
        )}
      {slots.analysis &&
        into(
          <div hidden={!slots.visible}>
            <CandidateAnalysis
              cells={result?.cells}
              selected={selected}
              calibrated={Boolean(saved.current?.calibration)}
              onSelect={(id) => {
                setSelected(id);
                onInspect?.();
              }}
            />
          </div>,
          slots.analysis,
        )}
      {slots.inspector &&
        into(
          <div hidden={!slots.visible}>
            <RegionInspector cell={cell} />
          </div>,
          slots.inspector,
        )}
      <label>
        <input
          id={idPrefix + "seg-labels"}
          type="checkbox"
          checked={showLabels}
          onChange={(e) => setShowLabels(e.target.checked)}
        />
        Show instance labels
      </label>
      {slots.calibration &&
        into(
          <div hidden={!slots.visible}>
            {" "}
            <label>
              Optional µm/original pixel
              <input
                id={idPrefix + "seg-scale"}
                type="number"
                step="any"
                value={scale}
                disabled={busy}
                onChange={(e) => setScale(e.target.value)}
              />
            </label>
            <label>
              Calibration reference
              <input
                id={idPrefix + "seg-calibration-reference"}
                value={reference}
                maxLength={1000}
                disabled={busy}
                onChange={(e) => setReference(e.target.value)}
              />
            </label>
          </div>,
          slots.calibration,
        )}
    </section>
  );
}
