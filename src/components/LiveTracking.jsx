import {
  into,
  CandidateTable,
  CandidateAnalysis,
  RegionInspector,
} from "./LabUI.jsx";
import React, { useEffect, useRef, useState } from "react";
import {
  CentroidTracker,
  DEFAULT_TRACKING,
  observationRows,
  trackingCalibration,
  trackingCSV,
  trackingParameters,
} from "../tracking.js";
import { fittedPoint } from "../live-segmentation.js";
import { loadOpenCV, detectContours } from "../tracking-opencv.js";
import { download } from "../browser-io.js";
import { useObjectURL } from "../hooks/useLiveLab.js";
import { trackDiagnostics } from "../live-media.js";
import { saveLibraryAsset } from "../specimen-library.js";
import TrajectoryAnalysis from "./TrajectoryAnalysis.jsx";

const initialSettings = {
  ...DEFAULT_TRACKING,
  darkObjects: false,
  minArea: 40,
  maxArea: 10000,
};
const NO_ROWS = Object.freeze([]);
const LIMIT = { samples: 120, bytes: 64 * 1024 * 1024, rows: 20000 };
function grayPreview(bytes, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d"),
    rgba = context.createImageData(width, height);
  for (let i = 0; i < bytes.length; i++)
    rgba.data.set([bytes[i], bytes[i], bytes[i], 255], i * 4);
  context.putImageData(rgba, 0, 0);
  const url = canvas.toDataURL("image/png");
  canvas.width = 0;
  return url;
}
const toPNG = (canvas) =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Frame encoding failed."))),
      "image/png",
    ),
  );
const dataURL = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Could not read retained frame."));
    r.readAsDataURL(blob);
  });
const hashBlob = async (blob) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
async function seek(video, time) {
  if (Math.abs(video.currentTime - time) < 0.00001 && video.readyState >= 2)
    return;
  await new Promise((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      video.removeEventListener("seeked", ok);
      video.removeEventListener("error", bad);
    };
    const ok = () => {
        done();
        resolve();
      },
      bad = () => {
        done();
        reject(new Error("Video decoding failed."));
      };
    const timer = setTimeout(() => {
      done();
      reject(new Error("Video seek timed out."));
    }, 10000);
    video.addEventListener("seeked", ok, { once: true });
    video.addEventListener("error", bad, { once: true });
    video.currentTime = time;
  });
}
export default function LiveTracking({
  active,
  video,
  overlay,
  connected,
  ready,
  diagnostics,
  onLockChange,
  slots = {},
  onInspect,
  onSource,
  libraryRecording,
  onRecordingLoaded,
}) {
  const [source, setSource] = useState("live"),
    [file, setFile] = useState(null),
    [fileReady, setFileReady] = useState(false);
  const [savedRun, setSavedRun] = useState("");
  const recordingMetadata = useRef(null);
  useEffect(() => {
    onSource?.(source);
  }, [source]);
  const fileURL = useObjectURL(file),
    replay = useRef(null),
    replayOverlay = useRef(null);
  const [params, setParams] = useState(initialSettings),
    [scale, setScale] = useState(""),
    [reference, setReference] = useState("");
  const [status, setStatus] = useState("idle"),
    [error, setError] = useState(""),
    [summary, setSummary] = useState({
      samples: 0,
      objects: 0,
      rows: 0,
      warnings: 0,
      bytes: 0,
    });
  const [visible, setVisible] = useState(true),
    [exporting, setExporting] = useState(false);
  const [pipeline, setPipeline] = useState({
    engine: "Not loaded — start tracking to initialize OpenCV",
    frames: 0,
  });
  const pipelineURL = useObjectURL(pipeline.blob);
  const generation = useRef(0),
    timer = useRef(null),
    mode = useRef("idle"),
    run = useRef(null),
    paths = useRef(new Map()),
    show = useRef(true);
  const setMode = (value) => {
    mode.current = value;
    setStatus(value);
  };
  const clearOverlay = () => {
    for (const ref of [overlay, replayOverlay]) {
      const c = ref.current;
      if (c) c.getContext("2d").clearRect(0, 0, c.width, c.height);
    }
  };
  function refresh(objects = []) {
    const r = run.current;
    if (!r) return;
    setSummary({
      samples: r.frames.length,
      objects: objects.filter((o) => o.x !== null).length,
      rows: r.rows.length,
      warnings: r.rows.filter((o) => o.uncertain).length,
      bytes: r.bytes,
    });
  }
  function end(value = "stopped", reason = "Tracking stopped") {
    generation.current++;
    clearTimeout(timer.current);
    const r = run.current;
    if (r && ["running", "loading"].includes(mode.current)) {
      const lost = r.tracker.breakContinuity(reason);
      if (r.context)
        r.rows.push(
          ...observationRows(lost, {
            ...r.context,
            sample: r.frames.length,
            observed_at: new Date().toISOString(),
            timing_basis: "Observer/cleanup event; no new frame sampled",
          }),
        );
      r.events.push({ at: new Date().toISOString(), type: value, reason });
      refresh();
    }
    setMode(!r && value === "stopped" ? "idle" : value);
    clearOverlay();
    setPipeline((previous) => ({ ...previous, reason }));
  }
  // Departure, hidden tabs and camera loss end processing without discarding data.
  useEffect(() => {
    if (!active) end("stopped", "Left Live Lab; identity continuity ended");
  }, [active]);
  useEffect(() => {
    if (
      source === "live" &&
      !connected &&
      ["running", "loading", "paused"].includes(mode.current)
    )
      end("stopped", "Camera disconnected or stopped");
  }, [connected, source]);
  useEffect(() => {
    if (source === "live" && connected && !ready && mode.current === "running")
      end(
        "stopped",
        "Source not ready or camera settings changing; reset before continuing",
      );
  }, [ready, connected, source]);
  useEffect(() => {
    onLockChange(["running", "loading", "paused"].includes(status));
  }, [status, onLockChange]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden && ["running", "loading"].includes(mode.current))
        end("paused", "Tab hidden; continuity ended");
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      generation.current++;
      clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  function reset() {
    if (
      run.current?.rows.length &&
      !window.confirm(
        "Discard this tracking run and retained frames? Export first to preserve them.",
      )
    )
      return false;
    end("idle");
    run.current = null;
    setPipeline((previous) => ({ engine: previous.engine, frames: 0 }));
    paths.current.clear();
    setError("");
    setSummary({ samples: 0, objects: 0, rows: 0, warnings: 0, bytes: 0 });
    if (replay.current) replay.current.currentTime = 0;
    return true;
  }
  useEffect(() => {
    if (!active || !libraryRecording) return;
    if (run.current && !reset()) {
      onRecordingLoaded?.();
      return;
    }
    setSource("file");
    recordingMetadata.current = libraryRecording.metadata;
    setFileReady(false);
    setFile(libraryRecording.file);
    onRecordingLoaded?.();
  }, [active, libraryRecording]);
  function draw(objects, width, height) {
    const canvas = (source === "live" ? overlay : replayOverlay).current;
    if (!canvas) return;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.lineWidth = Math.max(1.5, width / 600);
    ctx.font = `${Math.max(14, width / 45)}px monospace`;
    for (const o of objects) {
      if (o.x === null) {
        if (o.status === "lost") paths.current.delete(o.id);
        continue;
      }
      const points = paths.current.get(o.id) || [];
      points.push([o.x, o.y]);
      if (points.length > 200) points.shift();
      paths.current.set(o.id, points);
      if (!show.current) continue;
      ctx.strokeStyle =
        o.id === selectedRef.current
          ? "#ffbe46"
          : o.uncertain
            ? "#ffd166"
            : "#8de0bd";
      ctx.fillStyle = ctx.strokeStyle;
      if (o.boundary?.length) {
        ctx.beginPath();
        o.boundary.forEach(([x, y], i) =>
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y),
        );
        ctx.closePath();
        ctx.stroke();
      }
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(o.x, o.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillText(`${o.id}${o.uncertain ? " ?" : ""}`, o.x + 6, o.y - 6);
    }
  }
  async function start() {
    if (!active || !["idle", "paused"].includes(mode.current)) return;
    const token = ++generation.current;
    setError("");
    setMode("loading");
    setPipeline((previous) => ({
      ...previous,
      engine: "Initializing OpenCV.js…",
      reason: "",
    }));
    try {
      if (!run.current) {
        const p = trackingParameters(params),
          calibration = trackingCalibration(scale, reference);
        run.current = {
          id: crypto.randomUUID(),
          started_at: new Date().toISOString(),
          source,
          source_name:
            source === "live"
              ? diagnostics?.label || "Live browser camera"
              : file?.name,
          source_bytes: file?.size ?? null,
          parameters: p,
          calibration,
          track_settings: source === "live" ? diagnostics?.settings : null,
          tracker: new CentroidTracker(p),
          rows: [],
          frames: [],
          events: [],
          bytes: 0,
          nextTime: 0,
          context: null,
        };
        if (source === "file") run.current.source_sha256 = await hashBlob(file);
        if (source === "file")
          run.current.acquisition_metadata = recordingMetadata.current;
        if (token !== generation.current) return;
      }
      const { cv } = await loadOpenCV();
      if (token !== generation.current) return;
      const r = run.current;
      r.opencv_version =
        cv
          .getBuildInformation()
          .split("\n")
          .find((l) => l.includes("General configuration"))
          ?.trim() || "OpenCV.js 4.12";
      setPipeline((previous) => ({ ...previous, engine: r.opencv_version }));
      setMode("running");
      async function step() {
        if (token !== generation.current) return;
        const started = performance.now();
        try {
          const v = source === "live" ? video.current : replay.current;
          if (!v || v.readyState < 2 || !v.videoWidth)
            throw new Error("No decoded source frame available.");
          if (source === "file") {
            if (!Number.isFinite(v.duration) || v.duration <= 0)
              throw new Error(
                "Video duration is unavailable. Use a locally re-encoded video with finite duration metadata; no samples were inferred beyond an unknown end.",
              );
            if (r.nextTime >= v.duration) {
              end("stopped", "Recorded-video sample schedule completed");
              return;
            }
            await seek(v, r.nextTime);
            if (token !== generation.current) return;
          }
          const width = v.videoWidth,
            height = v.videoHeight;
          if (width * height > 40000000 || Math.max(width, height) > 32767)
            throw new Error(
              "Decoded frame exceeds the 40 MP/32767-side limit.",
            );
          const mediaTime = v.currentTime,
            wall = new Date().toISOString();
          if (
            r.lastMediaTime !== undefined &&
            mediaTime <= r.lastMediaTime &&
            source === "live"
          ) {
            timer.current = setTimeout(step, 100);
            return;
          }
          const original = document.createElement("canvas");
          original.width = width;
          original.height = height;
          const raw = original.getContext("2d");
          raw.drawImage(v, 0, 0);
          const w = Math.min(width, r.parameters.processingWidth),
            h = Math.max(1, Math.round((height * w) / width));
          const small = document.createElement("canvas");
          small.width = w;
          small.height = h;
          const ctx = small.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(original, 0, 0, w, h);
          const diagnostic = {};
          const detections = detectContours(
            cv,
            ctx.getImageData(0, 0, w, h),
            width,
            height,
            r.parameters,
            diagnostic,
          );
          const blob = await toPNG(original);
          original.width = 0;
          small.width = 0;
          const sha256 = await hashBlob(blob);
          if (token !== generation.current) return;
          if (
            r.bytes + blob.size > LIMIT.bytes ||
            r.frames.length >= LIMIT.samples ||
            r.rows.length +
              2 * (Math.max(1, detections.length) + r.tracker.tracks.size) >
              LIMIT.rows
          ) {
            end(
              "stopped",
              "Retention limit reached; export and reset to continue",
            );
            return;
          }
          if (r.lastDimensions && r.lastDimensions !== `${width}x${height}`)
            throw new Error(
              "Video dimensions changed. Export and reset; recalibrate for the new setup.",
            );
          r.lastDimensions = `${width}x${height}`;
          const sample = r.frames.length,
            objects = r.tracker.update(detections);
          const context = {
            run_id: r.id,
            sample,
            observed_at: wall,
            media_time_s: mediaTime,
            timing_basis:
              source === "live"
                ? "Browser readout time and video media clock; not sensor exposure time"
                : "Decoded media seek time; not original acquisition wall time",
            source: r.source_name,
            parameters: r.parameters,
            calibration: r.calibration,
          };
          r.context = context;
          r.rows.push(...observationRows(objects, context));
          const track =
            source === "live" ? v.srcObject?.getVideoTracks()[0] : null;
          r.frames.push({
            sample,
            observed_at: wall,
            media_time_s: mediaTime,
            original_width: width,
            original_height: height,
            processing_width: w,
            processing_height: h,
            track_settings: track ? trackDiagnostics(track).settings : null,
            sha256,
            blob,
            detections: objects,
            processing_diagnostics: {
              raw_contours: diagnostic.raw_contours,
              rejected_area: diagnostic.rejected_area,
              rejected_border: diagnostic.rejected_border,
              gray_min: diagnostic.gray_min,
              gray_max: diagnostic.gray_max,
            },
          });
          r.bytes += blob.size;
          r.lastMediaTime = mediaTime;
          r.nextTime = Number(
            ((sample + 1) * r.parameters.interval).toFixed(6),
          );
          draw(objects, width, height);
          setPipeline((previous) => ({
            ...previous,
            frames: r.frames.length,
            at: wall,
            width,
            height,
            processing_width: w,
            processing_height: h,
            raw: diagnostic.raw_contours,
            rejected: diagnostic.rejected_area,
            border: diagnostic.rejected_border,
            accepted: detections.length,
            gray_min: diagnostic.gray_min,
            gray_max: diagnostic.gray_max,
            blob,
            preprocessed: grayPreview(diagnostic.preprocessed, w, h),
            thresholded: grayPreview(diagnostic.thresholded, w, h),
            contours: (source === "live"
              ? overlay
              : replayOverlay
            ).current?.toDataURL("image/png"),
            reason: "",
          }));
          refresh(objects);
          if (r.frames.length >= LIMIT.samples) {
            end("stopped", "120-sample retention limit reached");
            return;
          }
          timer.current = setTimeout(
            step,
            source === "file"
              ? 0
              : Math.max(
                  0,
                  r.parameters.interval * 1000 - (performance.now() - started),
                ),
          );
        } catch (failure) {
          if (token === generation.current) {
            setError(failure.message);
            end("stopped", "Processing error: " + failure.message);
          }
        }
      }
      step();
    } catch (failure) {
      if (token === generation.current) {
        setError(failure.message);
        end("stopped", "Initialization error");
      }
    }
  }
  async function exportBundle(toLibrary = false) {
    const r = run.current;
    if (!r || exporting) return;
    setExporting(true);
    setError("");
    try {
      const frames = [];
      for (const frame of r.frames)
        frames.push({
          ...frame,
          blob: undefined,
          original_png: await dataURL(frame.blob),
        });
      const { tracker, ...metadata } = r;
      const json = JSON.stringify({
        ...metadata,
        frames,
        format: "peer-experimental-tracking-v1",
        limits: LIMIT,
        limitations:
          "Tentative contour detections and IDs, not validated cell segmentation. Original sampled decoded frames included. Full continuous video is retained separately. No accuracy estimate.",
      });
      if (toLibrary === true) {
        await saveLibraryAsset({
          id: r.id,
          kind: "tracking",
          name: "Tracking · " + r.started_at,
          blob: new Blob([json], { type: "application/json" }),
          metadata: { engine: r.opencv_version, observations: r.rows.length },
        });
        setSavedRun("Saved to Library");
      } else download(json, `peer-tracking-${r.id}.json`, "application/json");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setExporting(false);
    }
  }
  const [selected, setSelected] = useState(0);
  const selectedRef = useRef(0);
  function inspect(id) {
    selectedRef.current = id;
    setSelected(id);
    onInspect?.();
  }
  useEffect(() => {
    const canvas = (source === "live" ? overlay : replayOverlay).current;
    if (!canvas || !active) return;
    const pick = (e) => {
      const q = fittedPoint(
        canvas.getBoundingClientRect(),
        canvas.width,
        canvas.height,
        e.clientX,
        e.clientY,
      );
      if (!q) return;
      const ctx = canvas.getContext("2d");
      const objects = run.current?.frames.at(-1)?.detections || [];
      for (const o of objects) {
        if (!o.boundary?.length || o.x == null) continue;
        const path = new Path2D();
        o.boundary.forEach(([x, y], i) =>
          i ? path.lineTo(x, y) : path.moveTo(x, y),
        );
        path.closePath();
        if (ctx.isPointInPath(path, q.x, q.y)) {
          inspect(o.id);
          return;
        }
      }
    };
    canvas.addEventListener("click", pick);
    return () => canvas.removeEventListener("click", pick);
  }, [active, source]);

  const candidates = (run.current?.frames.at(-1)?.detections || [])
    .filter((c) => c.x != null)
    .map((c) => ({ id: c.id, x_px: c.x, y_px: c.y, area_px2: c.area }));
  const locked = status !== "idle",
    busy = ["running", "loading"].includes(status);
  return (
    <section
      className="panel tracking-panel"
      aria-labelledby="tracking-heading"
    >
      <div className="section-heading">
        <h2 id="tracking-heading">Experimental object tracking</h2>
        <span id="tracking-status" className="badge" role="status">
          {status.toUpperCase()}
        </span>
      </div>
      <p>
        Thresholded contours are potential objects, not validated biological
        cells. IDs are tentative. Crossings, merges and gaps can change
        identity. No detection accuracy is claimed.
      </p>
      <div className="tracking-fields">
        <label>
          Analysis source
          <select
            id="tracking-source"
            value={source}
            disabled={locked}
            onChange={(e) => {
              setSource(e.target.value);
              clearOverlay();
            }}
          >
            <option value="live">Live camera</option>
            <option value="file">Recorded local video</option>
          </select>
        </label>
        {source === "file" && (
          <label>
            Local video (up to 256 MiB)
            <input
              id="tracking-file"
              type="file"
              accept="video/*"
              disabled={locked}
              onChange={(e) => {
                const f = e.target.files?.[0];
                setFileReady(false);
                recordingMetadata.current = null;
                setError("");
                if (f && f.size > 256 * 1024 * 1024) {
                  setFile(null);
                  setError("Video exceeds 256 MiB input limit.");
                } else setFile(f || null);
              }}
            />
          </label>
        )}
      </div>
      {source === "file" && (
        <>
          {into(
            <div
              className="tracking-replay-stage"
              hidden={slots.visible === false}
            >
              <video
                id="tracking-replay"
                ref={replay}
                src={fileURL || undefined}
                muted
                playsInline
                preload="auto"
                onLoadedData={() => {
                  setFileReady(true);
                }}
                onError={() => {
                  setFileReady(false);
                  setError(
                    "This browser cannot decode the selected video. Use a supported recording format.",
                  );
                }}
                aria-label="Original recorded video for sampled analysis"
              />
              <canvas
                ref={replayOverlay}
                className="tracking-overlay tracking-selectable"
                aria-hidden="true"
              />
            </div>,
            slots.viewport,
          )}
          <p className="fine">
            Original file: {file?.name || "none selected"}. Deterministic
            sampling at 0, interval, 2 × interval…; seeking may map to the same
            decoded frame. This is not an all-frame decoder. Keep the original
            video and acquisition metadata separately.
          </p>
        </>
      )}
      <details>
        <summary>Detection and association settings</summary>
        <button disabled={locked} onClick={() => setParams(initialSettings)}>
          Reset detection settings
        </button>
        <p>Start with the default range. If debris appears, increase minimum area cautiously. A larger association radius allows longer jumps and increases the risk of linking neighbors.</p>
        <p>Association links candidates between samples. If paths cross or an ID is lost, pause and check the loss log against the frames. Treat gaps as uncertain and check focus before restarting.</p>
        <div className="tracking-fields">
          {[
            [
              "thresholdMode",
              "Threshold method",
              ["fixed", "otsu", "adaptive"],
            ],
            ["channel", "Intensity channel", ["gray", "red", "green", "blue"]],
          ].map(([key, label, values]) => (
            <label key={key}>
              {label}
              <select
                id={`tracking-${key}`}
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
            ["contrast", "Contrast multiplier", 0.1, 4, 0.1],
            ["brightness", "Brightness offset", -255, 255, 1],
            [
              "threshold",
              "Detection sensitivity · intensity threshold",
              0,
              255,
              1,
            ],
            ["minArea", "Minimum contour area (original px²)", 1, 40000000, 1],
            ["maxArea", "Maximum contour area (original px²)", 1, 40000000, 1],
            [
              "maxDistance",
              "Association radius per sample (original px)",
              1,
              10000,
              1,
            ],
            ["maxMissed", "Allowed missed samples", 0, 30, 1],
            ["interval", "Sample interval request (s)", 0.1, 10, 0.1],
            ["processingWidth", "Maximum processing width (px)", 160, 1024, 1],
            ["openRadius", "Opening radius (processing px)", 0, 5, 1],
            ["closeRadius", "Closing radius (processing px)", 0, 5, 1],
          ].map(([key, label, min, max, step]) => (
            <label key={key}>
              {label}
              <input
                id={`tracking-${key}`}
                type="number"
                min={min}
                max={max}
                step={step}
                disabled={locked}
                value={params[key]}
                onChange={(e) =>
                  setParams((p) => ({ ...p, [key]: e.target.value }))
                }
              />
            </label>
          ))}
          <label>
            Object polarity
            <select
              id="tracking-polarity"
              disabled={locked}
              value={params.darkObjects ? "dark" : "bright"}
              onChange={(e) =>
                setParams((p) => ({
                  ...p,
                  darkObjects: e.target.value === "dark",
                }))
              }
            >
              <option value="dark">Dark objects on light background</option>
              <option value="bright">Bright objects on dark background</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              disabled={locked}
              checked={params.excludeBorder}
              onChange={(e) =>
                setParams((p) => ({ ...p, excludeBorder: e.target.checked }))
              }
            />
            Exclude contours touching the image boundary (exterior background)
          </label>
        </div>
      </details>
      <p className="fine">
        Settings freeze for each run; reset to change them. Area and coordinates
        refer to original decoded pixels. A smaller processing width reduces
        detail. Threshold is an intensity cutoff, not a probability or
        confidence score. Optional calibration is user supplied and never
        inherited from a different still image.
      </p>
      <div className="button-row tracking-actions">
        <button
          id="tracking-start"
          className="primary"
          onClick={start}
          disabled={
            !active ||
            !["idle", "paused"].includes(status) ||
            (source === "live" ? !connected || !ready : !fileReady)
          }
        >
          {status === "paused" ? "Resume tracking" : "Start tracking"}
        </button>
        <button
          id="tracking-pause"
          onClick={() =>
            end("paused", "Paused; resumed objects receive new IDs")
          }
          disabled={!busy}
        >
          Pause tracking
        </button>
        <button
          id="tracking-stop"
          onClick={() => end("stopped", "Stopped by observer")}
          disabled={!busy && status !== "paused"}
        >
          Stop tracking
        </button>
        <button id="tracking-reset" onClick={reset} disabled={exporting}>
          Reset tracking
        </button>
        {into(
          <div hidden={slots.visible === false}>
            {" "}
            <button
              id="tracking-csv"
              disabled={!summary.rows || busy || exporting}
              onClick={() =>
                download(
                  trackingCSV(run.current.rows),
                  `peer-tracking-${run.current.id}.csv`,
                )
              }
            >
              Export tracking CSV
            </button>
            <button
              id="tracking-json"
              disabled={!summary.samples || busy || exporting}
              onClick={exportBundle}
            >
              {exporting
                ? "Preparing frames…"
                : "Export provenance + original frames"}
            </button>
            <button
              disabled={!summary.samples || busy || exporting}
              onClick={() => exportBundle(true)}
            >
              Save tracking run to Library
            </button>
            {savedRun && <p role="status">{savedRun}</p>}
          </div>,
          slots.exports,
        )}{" "}
      </div>
      <label className="tracking-toggle">
        <input
          id="tracking-overlays"
          type="checkbox"
          checked={visible}
          onChange={(e) => {
            setVisible(e.target.checked);
            show.current = e.target.checked;
            if (!e.target.checked) clearOverlay();
          }}
        />{" "}
        Show boundaries, tentative IDs and trajectories
      </label>
      <p id="tracking-summary" className="mono" role="status">
        {summary.samples} samples · {summary.objects} current objects ·{" "}
        {summary.rows} rows · {summary.warnings} uncertain/loss rows ·{" "}
        {(summary.bytes / 1048576).toFixed(1)} MiB original PNGs
      </p>
      {into(
        <div hidden={slots.visible === false}>
          {" "}
          <details
            className="pipeline-diagnostics"
            aria-label="Live processing evidence"
          >
            <summary>Advanced: processing evidence</summary>
            <p id="tracking-engine" role="status">
              {pipeline.engine}
            </p>
            <p id="tracking-pipeline">
              {pipeline.frames} processed frames
              {pipeline.at
                ? ` · last readout ${pipeline.at} · original ${pipeline.width}×${pipeline.height} → processing ${pipeline.processing_width}×${pipeline.processing_height} · grayscale ${pipeline.gray_min}–${pipeline.gray_max} · ${pipeline.raw} raw contours · ${pipeline.rejected} area-rejected · ${pipeline.border || 0} border-rejected · ${pipeline.accepted} accepted`
                : ""}
            </p>
            {pipeline.at && pipeline.accepted === 0 && (
              <p id="tracking-no-detections" className="callout" role="status">
                No contours survived these settings. Inspect the threshold
                image, polarity and area limits. Connected stained walls may
                form one oversized contour; this is not cell instance
                segmentation. Use the still-frame watershed workflow below.
              </p>
            )}
            {pipeline.reason && (
              <p id="tracking-stop-reason" role="status">
                {pipeline.reason}
              </p>
            )}
            {pipelineURL && (
              <div className="pipeline-gallery">
                <figure>
                  <img
                    src={pipelineURL}
                    alt="Actual last processed original video frame"
                  />
                  <figcaption>
                    Last original frame · overlays can lag the live feed
                  </figcaption>
                </figure>
                <figure>
                  <img
                    src={pipeline.preprocessed}
                    alt="Actual OpenCV contrast-adjusted grayscale processing image"
                  />
                  <figcaption>OpenCV preprocessed</figcaption>
                </figure>
                <figure>
                  <img
                    src={pipeline.thresholded}
                    alt="Actual OpenCV binary threshold foreground"
                  />
                  <figcaption>
                    OpenCV threshold · white is foreground
                  </figcaption>
                </figure>
                <figure>
                  <img
                    src={pipeline.contours}
                    alt="Actual last sampled contour boundaries, tentative IDs and trajectory overlays"
                  />
                  <figcaption>
                    Last sampled contours / tentative trajectories
                  </figcaption>
                </figure>
              </div>
            )}
          </details>
        </div>,
        slots.diagnostics,
      )}
      {error && (
        <p id="tracking-error" className="callout error" role="alert">
          {error}
        </p>
      )}
      <p className="fine">
        Live timestamps are browser readout times, not sensor exposure times.
        Pausing breaks continuity; resumed detections receive new IDs. At most
        120 samples, 64 MiB original PNGs, 20,000 rows and 100 objects/sample
        are retained. Exceeding a limit stops analysis with retained data.
        Download before reset or closing this tab. CSV contains detections/loss
        rows; JSON also contains empty samples, original sampled frames,
        contours, events, parameters and calibration.
      </p>
      {into(
        <div hidden={slots.visible === false}>
          {" "}
          <details>
            <summary>Association and loss log</summary>
            <div className="tracking-log" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th>Sample</th>
                    <th>ID</th>
                    <th>Status</th>
                    <th>Review note</th>
                  </tr>
                </thead>
                <tbody>
                  {run.current?.rows.slice(-30).map((r, i) => (
                    <tr key={i}>
                      <td>{r.sample}</td>
                      <td>{r.object_id}</td>
                      <td>
                        {r.status}
                        {r.uncertain ? " ?" : ""}
                      </td>
                      <td>
                        {r.warning ||
                          "Distance-gated match; identity unvalidated"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>,
        slots.diagnostics,
      )}
      {slots.calibration &&
        into(
          <div hidden={!slots.visible}>
            {" "}
            <label>
              Optional calibration (µm/original pixel)
              <input
                id="tracking-scale"
                disabled={locked}
                type="number"
                min="0"
                step="any"
                value={scale}
                onChange={(e) => setScale(e.target.value)}
                placeholder="Uncalibrated"
              />
            </label>
            <label>
              Calibration reference for this video setup
              <input
                id="tracking-reference"
                disabled={locked}
                value={reference}
                maxLength={1000}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Stage micrometer, date, configuration"
              />
            </label>
          </div>,
          slots.calibration,
        )}{" "}
      {slots.measurements &&
        into(
          <div hidden={!slots.visible}>
            <CandidateTable
              cells={candidates}
              selected={selected}
              onSelect={inspect}
            />
          </div>,
          slots.measurements,
        )}
      {slots.analysis &&
        into(
          <div hidden={!slots.visible}>
            <CandidateAnalysis cells={candidates} />
            <TrajectoryAnalysis key={run.current?.id ?? "empty"} enabled={slots.visible && !busy}
              rows={run.current?.rows ?? NO_ROWS} calibration={run.current?.calibration}
              runId={run.current?.id} timingBasis={source === "live" ? "Video media clock" : "Decoded recorded-video time"} />
          </div>,
          slots.analysis,
        )}
      {slots.inspector &&
        into(
          <div hidden={!slots.visible}>
            <RegionInspector cell={candidates.find((c) => c.id === selected)} />
          </div>,
          slots.inspector,
        )}
    </section>
  );
}
