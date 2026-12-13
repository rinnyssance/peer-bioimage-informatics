import {
  LabDialog,
  into,
  CandidateTable,
  CandidateAnalysis,
  RegionInspector,
  AgeStamp,
} from "./LabUI.jsx";
import React, { useEffect, useRef, useState } from "react";
import { BROWSER_ENGINE, segmentBrowser } from "../browser-segmentation.js";
import { loadOpenCV } from "../tracking-opencv.js";
import { saveLibraryAsset } from "../specimen-library.js";
import { supportsLocalEngine } from "../runtime-mode.js";
import { download, readDataURL } from "../browser-io.js";
import { trackingCalibration } from "../tracking.js";
import TrajectoryAnalysis from "./TrajectoryAnalysis.jsx";
import {
  SPECIMEN_PRESETS,
  LIVE_ENGINE,
  decodeMask,
  frameDifference,
  overlayIsCurrent,
  InstanceAssociator,
  instanceCSV,
  fittedPoint,
} from "../live-segmentation.js";
const NO_ROWS = Object.freeze([]);
const png = (canvas) =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("PNG encoding failed"))),
      "image/png",
    ),
  );
const sha = async (blob) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
function fingerprint(video) {
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 24;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(video, 0, 0, 32, 24);
  const rgba = x.getImageData(0, 0, 32, 24).data;
  return Float32Array.from(
    { length: 768 },
    (_, i) => (rgba[i * 4] + 2 * rgba[i * 4 + 1] + rgba[i * 4 + 2]) / 4,
  );
}
export default function LiveSegmentation({
  active,
  connected,
  ready,
  video,
  overlay,
  command,
  onLockChange,
  slots = {},
  onInspect,
}) {
  const local = supportsLocalEngine(window.location);
  const [preset, setPreset] = useState("plant"),
    [params, setParams] = useState({ ...SPECIMEN_PRESETS.plant.parameters });
  const [interval, setIntervalValue] = useState(0.5),
    [width, setWidth] = useState(640),
    [ttl, setTTL] = useState(2.5),
    [motion, setMotion] = useState(0.35),
    [maxGap, setMaxGap] = useState(0),
    [linkDistance, setLinkDistance] = useState(35);
  const [scale, setScale] = useState(""),
    [reference, setReference] = useState(""),
    [roiText, setRoiText] = useState("");
  const [opacity, setOpacity] = useState(0.85),
    [ids, setIds] = useState(false),
    [fill, setFill] = useState(false),
    [boundaries, setBoundaries] = useState(true);
  const [savedRun, setSavedRun] = useState("");
  const [status, setStatus] = useState("idle"),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("Start a camera, then start segmentation.");
  const [result, setResult] = useState(null),
    [selected, setSelected] = useState(0),
    [advanced, setAdvanced] = useState(false),
    [diagnosticImages, setDiagnosticImages] = useState(false);
  const [stats, setStats] = useState({
    samples: 0,
    accepted: 0,
    aligned: 0,
    discarded: 0,
    count: 0,
    latency: 0,
    mean: 0,
    cadence: 500,
  });
  const run = useRef(null),
    latest = useRef(null),
    current = useRef(null),
    generation = useRef(0),
    timer = useRef(null),
    abort = useRef(null),
    running = useRef(false),
    enabled = useRef(active),
    options = useRef({}),
    selectedRef = useRef(0),
    view = useRef("live"),
    diagnostics = useRef(false);
  enabled.current = active;
  options.current = { opacity, ids, fill, boundaries };
  selectedRef.current = selected;
  diagnostics.current = diagnosticImages;
  function clearPixels() {
    const c = overlay.current;
    if (c) c.getContext("2d").clearRect(0, 0, c.width, c.height);
  }
  function paint(forceBase = false, target = overlay.current) {
    const s = latest.current,
      c = target;
    if (!c || !s || (!enabled.current && !forceBase)) return;
    // Fit the camera and overlay using the original aspect ratio. The
    // processing dimensions may have been rounded independently.
    if (c.width !== s.base.width) c.width = s.base.width;
    if (c.height !== s.base.height) c.height = s.base.height;
    const x = c.getContext("2d");
    x.clearRect(0, 0, c.width, c.height);
    const synchronized = forceBase || view.current === "analyzed";
    if (synchronized) x.drawImage(s.base, 0, 0);
    const image = x.createImageData(s.result.width, s.result.height),
      a = s.labels,
      w = s.result.width;
    for (let i = 0; i < a.length; i++) {
      if (!a[i]) continue;
      const edge =
        i % w === 0 ||
        i % w === w - 1 ||
        i < w ||
        i >= a.length - w ||
        a[i - 1] !== a[i] ||
        a[i + 1] !== a[i] ||
        a[i - w] !== a[i] ||
        a[i + w] !== a[i];
      const chosen = selectedRef.current === a[i];
      if (
        (edge && options.current.boundaries) ||
        options.current.fill ||
        (chosen && edge)
      )
        image.data.set(
          chosen
            ? [255, 190, 70, Math.round(255 * options.current.opacity)]
            : [
                125,
                255,
                190,
                Math.round(255 * options.current.opacity * (edge ? 1 : 0.22)),
              ],
          i * 4,
        );
    }
    const layer = document.createElement("canvas");
    layer.width = s.result.width;
    layer.height = s.result.height;
    layer.getContext("2d").putImageData(image, 0, 0);
    x.imageSmoothingEnabled = false;
    x.drawImage(layer, 0, 0, c.width, c.height);
    layer.width = 0;
    if (options.current.ids) {
      x.font = "12px monospace";
      x.lineWidth = 3;
      for (const row of s.rows.filter((r) => r.mask_id)) {
        const text = String(row.object_id) + (row.uncertain ? "?" : "");
        x.strokeStyle = "#10252c";
        x.fillStyle = "#fff5df";
        x.strokeText(text, row.x_px, row.y_px);
        x.fillText(text, row.x_px, row.y_px);
      }
    }
  }
  function select(id) {
    setSelected(id);
    selectedRef.current = id;
    paint();
    onInspect?.();
  }
  function pause(
    reason = "Paused; showing the last analyzed frame, not a current live overlay",
  ) {
    running.current = false;
    generation.current++;
    clearTimeout(timer.current);
    abort.current?.abort();
    current.current = null;
    run.current?.associator.breakContinuity();
    run.current?.events.push({ at: new Date().toISOString(), reason });
    view.current = "analyzed";
    clearPixels();
    if (enabled.current) paint();
    setStatus(run.current ? "paused" : "idle");
    setNotice(reason);
    onLockChange(false);
  }
  useEffect(() => {
    paint();
  }, [opacity, ids, fill, boundaries, selected]);
  useEffect(() => {
    if (!active || !connected || !ready)
      pause(
        !active
          ? "Segmentation paused on mode change"
          : "Camera unavailable; segmentation paused",
      );
  }, [active, connected, ready]);
  useEffect(
    () => () => {
      running.current = false;
      generation.current++;
      clearTimeout(timer.current);
      abort.current?.abort();
      latest.current?.base?.close();
      clearPixels();
    },
    [],
  );
  useEffect(() => {
    if (command > 0) start();
  }, [command]);
  useEffect(() => {
    const c = overlay.current;
    if (!c) return;
    const pick = (e) => {
      const s = latest.current;
      if (!s) return;
      const q = fittedPoint(
        c.getBoundingClientRect(),
        s.result.width,
        s.result.height,
        e.clientX,
        e.clientY,
        s.base.width,
        s.base.height,
      );
      if (q) select(s.labels[q.y * s.result.width + q.x]);
    };
    c.addEventListener("click", pick);
    return () => c.removeEventListener("click", pick);
  }, [active]);
  useEffect(() => {
    if (!active) return;
    const watch = setInterval(() => {
      const s = current.current;
      if (!s || !connected || !ready) return;
      try {
        if (
          !overlayIsCurrent(
            s,
            performance.now(),
            fingerprint(video.current),
            run.current.ttl * 1000,
            run.current.motion,
          )
        ) {
          clearPixels();
          current.current = null;
          view.current = "analyzed";
          if (local) run.current.associator.breakContinuity();
          run.current.events.push({
            at: new Date().toISOString(),
            reason:
              "Movement/age guard switched to synchronized analyzed frame",
          });
          paint();
          setNotice(
            "Showing the analyzed sample because the live image changed. Camera acquisition continues.",
          );
        }
      } catch {
        clearPixels();
        current.current = null;
      }
    }, 250);
    return () => clearInterval(watch);
  }, [active, connected, ready]);
  function next(token, elapsed = 0) {
    const r = run.current;
    r.cadence = Math.max(r.interval * 1000, (r.ewma || 0) * 1.25);
    timer.current = setTimeout(
      () => sample(token),
      Math.max(100, r.cadence - elapsed),
    );
  }
  function retain(r, frame, rows = []) {
    const bytes = new TextEncoder().encode(JSON.stringify(frame)).length;
    if (
      r.frames.length >= 60 ||
      r.bytes + bytes > 64 * 1024 ** 2 ||
      r.rows.length + rows.length > 30000
    )
      throw Error("Retention limit reached. Export, then reset.");
    r.frames.push(frame);
    r.bytes += bytes;
    r.rows.push(...rows);
  }
  async function start() {
    if (!active || !connected || !ready || running.current) return;
    setError("");
    try {
      if (!run.current) {
        for (const [label, v, low, high] of [
          ["interval", interval, 0.25, 10],
          ["width", width, 160, 1024],
          ["overlay age", ttl, 0.25, 10],
          ["image-change threshold", motion, 0.05, 1],
        ])
          if (
            !Number.isFinite(Number(v)) ||
            Number(v) < low ||
            Number(v) > high
          )
            throw Error(`Invalid ${label}`);
        if (!Number.isInteger(Number(width)))
          throw Error("Processing width must be an integer");
        const roi = roiText.trim() ? roiText.split(",").map(Number) : null;
        if (
          roi &&
          (roi.length !== 4 ||
            !roi.every(Number.isFinite) ||
            !(
              0 <= roi[0] &&
              roi[0] < roi[2] &&
              roi[2] <= 1 &&
              0 <= roi[1] &&
              roi[1] < roi[3] &&
              roi[3] <= 1
            ))
        )
          throw Error("ROI must be left,top,right,bottom between 0 and 1");
        if (String(maxGap).trim() === "" || String(linkDistance).trim() === "")
          throw Error("Enter a gap limit and association distance.");
        const association = { maxMissed: Number(maxGap), maxDistance: Number(linkDistance) };
        const associator = new InstanceAssociator(association);
        run.current = {
          format: "peer-live-instances-v1",
          engine: local ? LIVE_ENGINE : BROWSER_ENGINE,
          id: crypto.randomUUID(),
          created_at: new Date().toISOString(),
          preset,
          parameters: { ...params, roi },
          interval: Number(interval),
          width: Number(width),
          ttl: Number(ttl),
          motion: Number(motion),
          calibration: trackingCalibration(scale, reference),
          association,
          associator,
          frames: [],
          rows: [],
          events: [],
          bytes: 0,
          attempts: 0,
          accepted: 0,
          live_aligned: 0,
          discarded: 0,
          latencies: [],
          ewma: 0,
        };
      }
      running.current = true;
      setStatus("running");
      onLockChange(true);
      const token = ++generation.current;
      if (!local) {
        setNotice("Preparing browser segmentation…");
        await loadOpenCV();
        if (token !== generation.current || !running.current) return;
      }
      setNotice(
        "Sampling locally; the interval adapts to measured processing time.",
      );
      sample(token);
    } catch (e) {
      if (running.current)
        pause("Segmentation paused. Try Resume after the engine is ready.");
      setError(e.message);
    }
  }
  async function sample(token) {
    if (!running.current || token !== generation.current) return;
    const r = run.current,
      started = performance.now();
    let timeout, base;
    try {
      const v = video.current,
        ow = v.videoWidth,
        oh = v.videoHeight;
      if (!ow || !oh || ow * oh > 8e6 || Math.max(ow, oh) > 4096)
        throw Error("Request a camera image within 8 MP / 4096 per side.");
      const source = document.createElement("canvas");
      source.width = ow;
      source.height = oh;
      source.getContext("2d").drawImage(v, 0, 0);
      const f = fingerprint(source),
        sampled_at = new Date().toISOString(),
        media_time_s = v.currentTime,
        time = started / 1000;
      const c = document.createElement("canvas");
      c.width = Math.min(r.width, ow);
      c.height = Math.max(1, Math.round((oh * c.width) / ow));
      c.getContext("2d").drawImage(source, 0, 0, c.width, c.height);
      const sourceBlob = await png(source),
        same = ow === c.width && oh === c.height,
        processingBlob = same ? sourceBlob : await png(c),
        original = await readDataURL(sourceBlob),
        image = same ? original : await readDataURL(processingBlob),
        original_sha256 = await sha(sourceBlob);
      source.width = 0;
      if (token !== generation.current) return;
      const controller = new AbortController();
      abort.current = controller;
      timeout = setTimeout(
        () => controller.abort(),
        Math.min(30000, Math.max(12000, (r.ewma || 2500) * 4 + 2000)),
      );
      let response, value;
      if (local) {
        response = await fetch("http://127.0.0.1:4174/segment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image,
            parameters: r.parameters,
            live: true,
            diagnostics: diagnostics.current,
          }),
          signal: controller.signal,
        });
        value = await response.json();
      } else {
        try {
          value = await segmentBrowser(c, processingBlob, r.parameters, {
            diagnostics: diagnostics.current,
            signal: controller.signal,
          });
          response = { ok: true };
        } catch (error) {
          if (!error.message.includes("No usable intensity variation"))
            throw error;
          value = { error: error.message };
          response = { ok: false, status: 400 };
        }
      }
      if (token !== generation.current) return;
      const latency = performance.now() - started;
      r.ewma = r.ewma ? 0.7 * r.ewma + 0.3 * latency : latency;
      if (!response.ok) {
        if (
          response.status === 400 &&
          value.error?.includes("No usable intensity variation")
        ) {
          r.attempts++;
          r.discarded++;
          retain(r, {
            sample: r.attempts,
            sampled_at,
            sample_time_s: time,
            source_png: original,
            processing_png: same ? null : image,
            processing_same_as_original: same,
            original_sha256,
            latency_ms: latency,
            result: { failed: true, count: 0, error: value.error },
          });
          r.associator.breakContinuity();
          current.current = null;
          view.current = "analyzed";
          clearPixels();
          paint();
          setNotice(
            "Low-contrast sample skipped. Check focus or channel; sampling continues.",
          );
          setStats((s) => ({
            ...s,
            samples: r.attempts,
            discarded: r.discarded,
          }));
          next(token, latency);
          return;
        }
        throw Error(value.error || "Local engine request failed");
      }
      if (value.engine !== r.engine || value.output_profile !== "live-compact")
        throw Error("Restart the local Python engine from this checkout.");
      if (
        value.width !== c.width ||
        value.height !== c.height ||
        v.videoWidth !== ow ||
        v.videoHeight !== oh
      )
        throw Error("Camera/image grid changed. Reset segmentation.");
      base = await createImageBitmap(sourceBlob);
      if (token !== generation.current) return;
      const labels = decodeMask(value),
        change = frameDifference(f, fingerprint(v)),
        valid = overlayIsCurrent(
          { started, fingerprint: f },
          performance.now(),
          fingerprint(v),
          r.ttl * 1000,
          r.motion,
        ),
        sx = ow / value.width,
        sy = oh / value.height;
      r.attempts++;
      r.accepted++;
      r.latencies.push(latency);
      if (valid) r.live_aligned++;
      else r.discarded++;
      const sceneChanged =
        latest.current &&
        frameDifference(latest.current.fingerprint, f) > r.motion;
      const uncertainFrame = local ? !valid : Boolean(sceneChanged);
      if (uncertainFrame) {
        r.associator.breakContinuity();
        r.events.push({
          at: sampled_at,
          reason: "Field change broke tentative identity continuity",
        });
      }
      let rows = r.associator.update(value.cells, {
        sx,
        sy,
        time,
        calibration: r.calibration,
      });
      if (uncertainFrame)
        rows = rows.map((row) => ({
          ...row,
          uncertain: true,
          warning:
            "Field changed between usable samples; temporal correspondence not established",
          displacement_px: null,
          displacement_um: null,
          estimated_velocity_px_s: null,
          estimated_velocity_um_s: null,
        }));
      rows = rows.map((row) => ({
        ...row,
        run_id: r.id,
        sample: r.attempts,
        sampled_at,
        media_time_s,
        engine: value.engine,
        source_sha256: value.source_sha256,
        original_sha256,
        processing_width: value.width,
        processing_height: value.height,
        original_width: ow,
        original_height: oh,
        scale_x: sx,
        scale_y: sy,
        calibration_json: JSON.stringify(r.calibration),
        parameters_json: JSON.stringify(value.parameters),
      }));
      const { images, ...numeric } = value;
      retain(
        r,
        {
          sample: r.attempts,
          sampled_at,
          sample_time_s: time,
          media_time_s,
          original_width: ow,
          original_height: oh,
          source_png: original,
          processing_png: same ? null : image,
          processing_same_as_original: same,
          original_sha256,
          latency_ms: latency,
          shown_on_live_feed: valid,
          display_view: valid ? "live-overlay" : "synchronized-analyzed-frame",
          image_change_score: change,
          response_age_ms: performance.now() - started,
          result: numeric,
        },
        rows,
      );
      latest.current?.base.close();
      latest.current = {
        started,
        fingerprint: f,
        result: value,
        labels,
        rows,
        base,
        sampled_at,
      };
      base = null;
      current.current = valid ? latest.current : null;
      view.current = valid ? "live" : "analyzed";
      setSelected(0);
      selectedRef.current = 0;
      clearPixels();
      paint();
      setResult(value);
      setStats({
        samples: r.attempts,
        accepted: r.accepted,
        aligned: r.live_aligned,
        discarded: r.discarded,
        count: value.count,
        latency,
        mean: r.latencies.reduce((a, b) => a + b, 0) / r.latencies.length,
        cadence: Math.max(r.interval * 1000, r.ewma * 1.25),
      });
      setNotice(
        valid
          ? "Fresh candidate overlay."
          : "Synchronized analyzed frame; live acquisition continues without delayed overlays.",
      );
      next(token, performance.now() - started);
    } catch (e) {
      if (token !== generation.current) return;
      pause("Processing paused. Last analyzed sample retained.");
      setError(
        e.name === "AbortError"
          ? "Engine deadline exceeded. Wait for its current job, then Resume."
          : local && e instanceof TypeError
            ? "Local engine unavailable. Start Peer Local, then Resume."
            : e.message,
      );
    } finally {
      base?.close();
      clearTimeout(timeout);
    }
  }
  function reset() {
    pause("Reset; no retained candidates.");
    setSavedRun("");
    latest.current?.base.close();
    latest.current = null;
    current.current = null;
    run.current = null;
    clearPixels();
    setResult(null);
    setSelected(0);
    setError("");
    setStatus("idle");
    setStats({
      samples: 0,
      accepted: 0,
      aligned: 0,
      discarded: 0,
      count: 0,
      latency: 0,
      mean: 0,
      cadence: 500,
    });
  }
  const locked = !!run.current,
    visible = slots.visible ?? active,
    cell = result?.cells.find((c) => c.id === selected);
  function runJSON(r) {
    const { associator, ...data } = r;
    return JSON.stringify({
      ...data,
      scientifically_validated: false,
      timing_basis: "Browser monotonic readout, not exposure time",
    });
  }
  async function saveRun() {
    const r = run.current;
    if (!r?.frames.length) return;
    setSavedRun("Saving…");
    try {
      await saveLibraryAsset({
        id: r.id,
        kind: "live-segmentation",
        name: "Live segment & track · " + r.created_at,
        blob: new Blob([runJSON(r)], { type: "application/json" }),
        metadata: {
          engine: r.engine,
          samples: r.frames.length,
          observations: r.rows.length,
        },
      });
      if (run.current === r) setSavedRun("Saved to Library");
    } catch (error) {
      if (run.current === r) setSavedRun(error.message);
    }
  }
  const exports = (
    <div hidden={!visible}>
      <button
        id="live-seg-csv"
        disabled={!run.current?.rows.length || status === "running"}
        onClick={() =>
          download(
            instanceCSV(run.current.rows),
            `peer-live-instances-${run.current.id}.csv`,
          )
        }
      >
        Candidate CSV
      </button>
      <button
        id="live-seg-json"
        disabled={!run.current?.frames.length || status === "running"}
        onClick={() => {
          const r = run.current;
          download(
            runJSON(r),
            `peer-live-instances-${r.id}.json`,
            "application/json",
          );
        }}
      >
        Originals, masks and provenance (JSON)
      </button>
      <button
        id="live-seg-image"
        disabled={!result}
        onClick={() => {
          const c = document.createElement("canvas");
          paint(true, c);
          c.toBlob((b) => {
            if (b) download(b, "peer-analyzed-sample.png", "image/png");
            c.width = 0;
          }, "image/png");
        }}
      >
        Analyzed image (PNG)
      </button>
    </div>
  );
  return (
    <section className="live-instance-panel" aria-labelledby="live-seg-heading">
      <h2 id="live-seg-heading">Live segmentation</h2>
      <p className="fine" id="live-seg-engine">
        {local
          ? "Peer Local watershed"
          : "Browser masks · tentative region tracking"}
      </p>
      <p className="fine">Start with a focused preview and choose a preset. Start Segment &amp; Track, then pause to compare outlines with the image. Save the run to Library before resetting.</p>
      <div className="lab-essential">
        <label>
          Specimen starting preset
          <select
            id="live-seg-preset"
            value={preset}
            disabled={locked}
            onChange={(e) => {
              setPreset(e.target.value);
              setParams({ ...SPECIMEN_PRESETS[e.target.value].parameters });
              setRoiText("");
            }}
          >
            {Object.entries(SPECIMEN_PRESETS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <div className="button-row">
          <button
            id="live-seg-start"
            className="primary"
            disabled={!active || !connected || !ready || status === "running"}
            onClick={start}
          >
            {status === "paused" ? "Resume" : "Start Segment & Track"}
          </button>
          <button
            id="live-seg-pause"
            disabled={status !== "running"}
            onClick={() => pause()}
          >
            Pause
          </button>
          <button id="live-seg-reset" onClick={reset}>
            Reset
          </button>
          <button
            disabled={
              !run.current?.frames.length ||
              status === "running" ||
              savedRun === "Saving…"
            }
            onClick={saveRun}
          >
            Save run to Library
          </button>
        </div>
        {savedRun && <p role="status">{savedRun}</p>}
        <div
          className="lab-mask-options"
          role="group"
          aria-label="Candidate overlays"
        >
          <label className="lab-check">
            <input
              id="live-seg-boundaries"
              type="checkbox"
              checked={boundaries}
              onChange={(e) => setBoundaries(e.target.checked)}
            />
            Boundaries
          </label>
          <label className="lab-check">
            <input
              id="live-seg-ids"
              type="checkbox"
              checked={ids}
              onChange={(e) => setIds(e.target.checked)}
            />
            Instance labels
          </label>
          <label className="lab-check">
            <input
              id="live-seg-fill"
              type="checkbox"
              checked={fill}
              onChange={(e) => setFill(e.target.checked)}
            />
            Filled masks
          </label>
        </div>
        <label>
          Boundary opacity
          <input
            id="live-seg-opacity"
            type="range"
            min="0"
            max="1"
            step=".05"
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
          />
        </label>
        <button id="live-seg-advanced" onClick={() => setAdvanced(true)}>
          Advanced Settings
        </button>
      </div>
      <p id="live-seg-status" className="badge" role="status">
        {status}
      </p>
      <p id="live-seg-notice" role="status">
        {notice}
      </p>
      {error && (
        <p id="live-seg-error" className="callout error" role="alert">
          {error}
        </p>
      )}
      <p
        id="live-seg-summary"
        className="mono fine"
        data-samples={stats.samples}
        data-accepted={stats.accepted}
        data-live-aligned={stats.aligned}
        data-discarded={stats.discarded}
        data-count={stats.count}
      >
        {stats.accepted} analyzed · {stats.count} candidates ·{" "}
        {stats.latency.toFixed(0)} ms · adaptive interval{" "}
        {(stats.cadence / 1000).toFixed(2)} s
      </p>
      {into(exports, slots.exports)}
      {slots.measurements &&
        into(
          <div hidden={!visible}>
            <CandidateTable
              cells={result?.cells}
              selected={selected}
              onSelect={select}
            />
          </div>,
          slots.measurements,
        )}
      {slots.analysis &&
        into(
          <div hidden={!visible}>
            <CandidateAnalysis
              cells={result?.cells}
              selected={selected}
              onSelect={select}
              calibrated={Boolean(run.current?.calibration)}
            />
            <TrajectoryAnalysis key={run.current?.id ?? "empty"} enabled={visible && status !== "running"}
              rows={run.current?.rows ?? NO_ROWS} calibration={run.current?.calibration}
              runId={run.current?.id} timingBasis="Browser monotonic sample readout" />
          </div>,
          slots.analysis,
        )}
      {slots.inspector &&
        into(
          <div hidden={!visible}>
            <RegionInspector cell={cell} />
          </div>,
          slots.inspector,
        )}
      {slots.viewport &&
        into(
          <div
            id="live-seg-view-status"
            className="lab-viewport-hud"
            hidden={!visible || !latest.current}
            data-view={view.current}
          >
            {view.current === "analyzed"
              ? "Synchronized analyzed sample — not the current live frame"
              : "Fresh live overlay"}{" "}
            · sampled {latest.current?.sampled_at} · age{" "}
            <AgeStamp started={latest.current?.started} /> · camera{" "}
            {connected ? "still acquiring" : "stopped"}
          </div>,
          slots.viewport,
        )}
      {slots.calibration &&
        into(
          <div hidden={!visible}>
            <label>
              µm/original pixel
              <input
                id="live-seg-scale"
                disabled={locked}
                value={scale}
                onChange={(e) => setScale(e.target.value)}
              />
            </label>
            <label>
              Calibration reference
              <input
                id="live-seg-reference"
                disabled={locked}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                maxLength={1000}
              />
            </label>
            <p>Reset to change a run's calibration. No inherited scale.</p>
          </div>,
          slots.calibration,
        )}
      {slots.diagnostics &&
        into(
          <div hidden={!visible}>
            <p>
              {stats.samples} sampled · {stats.accepted} analyzed ·{" "}
              {stats.aligned} aligned to live · {stats.discarded} excluded from
              live overlay · mean {stats.mean.toFixed(0)} ms
            </p>
            <label>
              <input
                type="checkbox"
                checked={diagnosticImages}
                onChange={(e) => setDiagnosticImages(e.target.checked)}
              />
              Generate diagnostic images on next sample (adds processing cost)
            </label>
            {result && (
              <>
                <p>
                  Source frame {latest.current?.base.width} ×{" "}
                  {latest.current?.base.height} px. Mask computed at{" "}
                  {result.width} × {result.height} px and aligned to the full
                  source.
                </p>
                <p>
                  {result.warnings.join(" ")} · {result.foreground_components}{" "}
                  components · {result.seeds} seeds · engine{" "}
                  {result.elapsed_processing_s.toFixed(3)} s
                </p>
                <div className="pipeline-gallery">
                  {Object.entries(result.images).map(([name, src]) => (
                    <figure key={name}>
                      <img
                        src={src}
                        alt={`Sampled ${name}; not the current camera frame`}
                      />
                      <figcaption>{name}</figcaption>
                    </figure>
                  ))}
                </div>
              </>
            )}
            <details>
              <summary>Processing events</summary>
              <pre>
                {JSON.stringify(run.current?.events.slice(-15) || [], null, 2)}
              </pre>
            </details>
          </div>,
          slots.diagnostics,
        )}
      <LabDialog
        title="Advanced segmentation settings"
        id="live-seg-advanced-dialog"
        open={advanced}
        onClose={() => setAdvanced(false)}
      >
        <p>
          Starting values only. One request at a time; cadence adapts to
          measured latency. Reset to change run parameters.
        </p>
        <button disabled={locked} onClick={() => {
          setParams({ ...SPECIMEN_PRESETS[preset].parameters });
          setRoiText("");
        }}>Reset preset and region</button>
        <p>Region of interest (ROI) limits analysis to part of the frame. Enter fractions from the top left or leave blank for the whole image. Smaller processing widths reduce detail. Longer intervals may miss fast movement.</p>
        <p>Association distance limits jumps between samples. Allowing more missing samples may link different objects. Overlay age and image-change limits help hide stale results.</p>
        <div className="tracking-fields">
          {[
            [
              "Interval request (s)",
              interval,
              setIntervalValue,
              0.25,
              10,
              0.25,
              "interval",
            ],
            ["Processing width", width, setWidth, 160, 1024, 1, "width"],
            ["Association distance (original px)", linkDistance, setLinkDistance, 1, 10000, 1, "link-distance"],
            ["Missing samples before track loss", maxGap, setMaxGap, 0, 30, 1, "max-gap"],
            [
              "Live-overlay maximum age (s)",
              ttl,
              setTTL,
              0.25,
              10,
              0.25,
              "ttl",
            ],
            [
              "Image-change rejection",
              motion,
              setMotion,
              0.05,
              1,
              0.05,
              "motion",
            ],
          ].map(([label, value, set, min, max, step, id]) => (
            <label key={id}>
              {label}
              <input
                id={`live-seg-${id}`}
                type="number"
                disabled={locked}
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(e) => set(e.target.value)}
              />
            </label>
          ))}
          {[
            ["channel", ["red", "green", "blue", "gray"]],
            ["preset", ["interiors", "bright", "dark"]],
            ["threshold_mode", ["fixed", "otsu", "adaptive"]],
          ].map(([key, values]) => (
            <label key={key}>
              {key}
              <select
                id={`live-seg-${key}`}
                disabled={locked}
                value={params[key]}
                onChange={(e) =>
                  setParams((p) => ({ ...p, [key]: e.target.value }))
                }
              >
                {values.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          {[
            ["threshold", 0, 1, 0.01],
            ["min_area", 1, 4000000, 1],
            ["max_area", 1, 4000000, 1],
            ["sigma", 0, 5, 0.1],
            ["gamma", 0.1, 3, 0.1],
            ["seed_distance", 1, 100, 1],
            ["open_radius", 0, 5, 1],
            ["close_radius", 0, 5, 1],
          ].map(([key, min, max, step]) => (
            <label key={key}>
              {key}
              <input
                id={`live-seg-${key}`}
                disabled={locked}
                type="number"
                min={min}
                max={max}
                step={step}
                value={params[key]}
                onChange={(e) =>
                  setParams((p) => ({ ...p, [key]: Number(e.target.value) }))
                }
              />
            </label>
          ))}
          <label>
            ROI left,top,right,bottom (0–1; blank full frame)
            <input
              id="live-seg-roi"
              disabled={locked}
              value={roiText}
              onChange={(e) => setRoiText(e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              disabled={locked}
              checked={params.exclude_border}
              onChange={(e) =>
                setParams((p) => ({ ...p, exclude_border: e.target.checked }))
              }
            />
            Exclude image/ROI-border components
          </label>
        </div>
        <p>
          Labels and boundaries are candidates. Parameters do not identify a
          specimen. Delayed or displaced masks are shown only on their matching
          analyzed frame.
        </p>
      </LabDialog>
    </section>
  );
}
