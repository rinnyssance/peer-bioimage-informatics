import React, { useState, useRef, useMemo, useCallback } from "react";
import LiveTracking from "./LiveTracking.jsx";
import LiveSegmentation from "./LiveSegmentation.jsx";
import CellSegmentation from "./CellSegmentation.jsx";
import { LabDialog } from "./LabUI.jsx";
import { Link } from "react-router-dom";
import { useLiveLab, useObjectURL } from "../hooks/useLiveLab.js";
import { captureSource, mediaExtension } from "../live-media.js";
import { download } from "../browser-io.js";
import { LIMITS } from "../session-limits.js";
import { supportsLocalEngine } from "../runtime-mode.js";
import ImageAdjustments from "./ImageAdjustments.jsx";
import { DEFAULT_RECIPE, displayFilter } from "../display-recipe.js";
const stamp = (value) => value.replace(/[:.]/g, "-");
export default function LiveLab({ active, onTransfer, transferring }) {
  const [recipe, setRecipe] = useState(DEFAULT_RECIPE);
  const [comparison, setComparison] = useState("processed");
  const lab = useLiveLab(active),
    stillURL = useObjectURL(lab.still?.blob),
    clipURL = useObjectURL(lab.clip?.blob);
  const [mode, setMode] = useState("observation"),
    [segmentSource, setSegmentSource] = useState("live"),
    [trackingSource, setTrackingSource] = useState("live");
  const [sideOpen, setSideOpen] = useState(() => window.innerWidth >= 1000),
    [sideTab, setSideTab] = useState("controls"),
    [drawerOpen, setDrawerOpen] = useState(true),
    [drawerTab, setDrawerTab] = useState("measurements"),
    [drawerHeight, setDrawerHeight] = useState(170);
  const [dialog, setDialog] = useState(null),
    [segCommand, setSegCommand] = useState(0),
    [trackingLocked, setTrackingLocked] = useState(false),
    [segLocked, setSegLocked] = useState(false),
    [transferError, setTransferError] = useState("");
  const trackingOverlay = useRef(null),
    segmentationOverlay = useRef(null),
    viewport = useRef(null);
  const [ports, setPorts] = useState({});
  const slotRefs = useMemo(
    () =>
      Object.fromEntries(
        [
          "viewport",
          "measurements",
          "analysis",
          "inspector",
          "diagnostics",
          "exports",
          "calibration",
        ].map((key) => [
          key,
          (node) =>
            setPorts((p) => (p[key] === node ? p : { ...p, [key]: node })),
        ]),
      ),
    [],
  );
  const slots = {
    ...ports,
    visible: active && mode === "segmentation" && segmentSource === "live",
  };
  const snapshotSlots = {
    ...ports,
    visible: active && mode === "segmentation" && segmentSource === "snapshot",
  };
  const trackSlots = { ...ports, visible: active && mode === "tracking" };
  const connected = lab.status === "streaming",
    busy = lab.status === "requesting",
    recording = lab.recordState !== "idle";
  const frameName = lab.still
    ? `peer-capture-${stamp(lab.still.metadata.captured_at)}.png`
    : "";
  const clipName = lab.clip
    ? `peer-recording-${stamp(lab.clip.metadata.started_at)}.${mediaExtension(lab.clip.mimeType)}`
    : "";
  async function transfer() {
    if (!lab.still || transferring) return;
    setTransferError("");
    try {
      await onTransfer(
        new File([lab.still.blob], frameName, { type: "image/png" }),
        captureSource(lab.still.metadata),
      );
    } catch (e) {
      setTransferError(e.message);
    }
  }
  function resizeDrawer(event) {
    const start = event.clientY,
      height = drawerHeight;
    event.currentTarget.setPointerCapture(event.pointerId);
    const move = (e) =>
      setDrawerHeight(
        Math.max(
          110,
          Math.min(window.innerHeight * 0.55, height + start - e.clientY),
        ),
      );
    const target = event.currentTarget;
    target.addEventListener("pointermove", move);
    target.addEventListener(
      "pointerup",
      () => {
        target.removeEventListener("pointermove", move);
      },
      { once: true },
    );
  }
  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else
      viewport.current
        ?.requestFullscreen()
        .catch((e) => setTransferError(e.message));
  }
  const modeLabel =
    mode === "observation"
      ? "Observe"
      : mode === "segmentation"
        ? "Segment"
        : "Track";
  return (
    <section
      id="live"
      className="view live-lab lab-workspace"
      hidden={!active}
      style={{ "--drawer-height": drawerOpen ? `${drawerHeight}px` : "36px" }}
    >
      <div className="lab-toolbar" aria-label="Microscope acquisition">
        <label htmlFor="live-device">
          Available camera
          <select
            id="live-device"
            value={lab.selected}
            disabled={connected || busy}
            onChange={(event) => lab.setSelected(event.target.value)}
          >
            <option value="">Browser default camera</option>
            {lab.selected &&
              lab.devices &&
              !lab.devices.some(
                (device) => device.deviceId === lab.selected,
              ) && (
                <option value={lab.selected} disabled>
                  Previously selected input · not currently listed
                </option>
              )}
            {lab.devices?.map((device, index) => (
              <option
                key={device.deviceId || index}
                value={device.deviceId}
                disabled={!device.deviceId}
              >
                {device.label ||
                  `Unlabeled video input ${index + 1} (permission may be needed)`}
              </option>
            ))}
          </select>
        </label>
        <button
          id="live-start"
          hidden={connected || busy}
          className="primary"
          onClick={lab.start}
          disabled={!lab.available || connected || busy || recording}
        >
          Start camera
        </button>
        <button
          id="live-stop"
          hidden={!connected && !busy}
          onClick={lab.stop}
          disabled={!connected && !busy}
        >
          {busy ? "Cancel request" : "Stop camera"}
        </button>
        <button
          id="live-capture"
          className="primary"
          onClick={lab.capture}
          disabled={
            !connected ||
            !lab.ready ||
            lab.muted ||
            lab.capturing ||
            lab.applying
          }
        >
          {lab.capturing ? "Capturing…" : "Capture still frame"}
        </button>
        <button
          id="live-record"
          hidden={recording}
          onClick={lab.record}
          disabled={
            !connected ||
            !lab.ready ||
            lab.muted ||
            recording ||
            Boolean(lab.clip) ||
            lab.applying ||
            typeof MediaRecorder === "undefined"
          }
        >
          Record video
        </button>
        <button
          id="live-record-stop"
          hidden={!recording}
          onClick={lab.stopRecording}
          disabled={lab.recordState !== "recording"}
        >
          {lab.recordState === "finishing"
            ? "Finishing clip…"
            : "Stop recording"}
        </button>
        <button onClick={fullscreen} id="live-fullscreen">
          Fullscreen
        </button>
        <button id="camera-settings" onClick={() => setDialog("camera")}>
          Camera settings
        </button>
        <span id="live-status" className="badge" role="status">
          {busy
            ? "Permission requested"
            : connected
              ? lab.muted
                ? "Camera muted"
                : lab.ready
                  ? "Camera active"
                  : "Waiting for frame"
              : lab.status === "error"
                ? "Camera error"
                : "Camera stopped"}
        </span>
        <button
          id="lab-toggle-inspector"
          onClick={() => setSideOpen((x) => !x)}
          aria-expanded={sideOpen}
        >
          Inspector
        </button>
      </div>
      <div
        className="lab-workspace-body"
        data-side={sideOpen ? "open" : "closed"}
      >
        <div className="lab-center">
          <div className="lab-mode-bar" role="group" aria-label="Live Lab mode">
            {[
              ["observation", "Observe"],
              ["segmentation", "Segment"],
              ["tracking", "Track"],
            ].map(([key, label]) => (
              <button
                key={key}
                id={`live-mode-${key}`}
                aria-pressed={mode === key}
                onClick={() => setMode(key)}
              >
                {label}
              </button>
            ))}
            {mode === "segmentation" && (
              <select
                aria-label="Segmentation source"
                id="segment-source"
                value={segmentSource}
                onChange={(e) => setSegmentSource(e.target.value)}
              >
                <option value="live">Live sampling</option>
                <option value="snapshot">Snapshot</option>
              </select>
            )}
            <button
              id="lab-calibration"
              onClick={() => setDialog("calibration")}
            >
              Calibration
            </button>
            <button onClick={() => setDialog("help")}>Help</button>
          </div>
          <div
            ref={viewport}
            className="lab-viewport live-video-stage"
            id="lab-viewport"
          >
            <video
              id="live-video"
              ref={lab.video}
              hidden={
                (mode === "segmentation" && segmentSource === "snapshot") ||
                (mode === "tracking" && trackingSource === "file")
              }
              autoPlay
              muted
              playsInline
              onLoadedData={lab.frameReady}
              onResize={lab.refreshDiagnostics}
              aria-label="Original microscope camera preview"
              style={{
                filter:
                  mode === "observation" && comparison === "processed"
                    ? displayFilter(recipe)
                    : "none",
              }}
            />
            <canvas
              ref={trackingOverlay}
              className="tracking-overlay tracking-selectable"
              hidden={mode !== "tracking" || trackingSource !== "live"}
              aria-hidden="true"
            />
            <canvas
              id="live-seg-overlay"
              ref={segmentationOverlay}
              className="tracking-overlay live-selectable"
              hidden={mode !== "segmentation" || segmentSource !== "live"}
              aria-label="Candidate region overlay; use the Measurements table for keyboard selection"
            />
            <div ref={slotRefs.viewport} className="lab-viewport-port" />
            {!connected &&
              !(
                (mode === "segmentation" && segmentSource === "snapshot") ||
                (mode === "tracking" && trackingSource === "file")
              ) && (
                <div className="lab-empty">
                  <strong>
                    {busy
                      ? "Grant camera permission in the browser"
                      : "Start a camera to observe"}
                  </strong>
                  <span>
                    No microscope connection or physical scale is assumed.
                  </span>
                </div>
              )}
            <button className="lab-exit-fullscreen" onClick={fullscreen}>
              Exit fullscreen
            </button>
          </div>
          <div className="lab-inline-status" role="status">
            <span id="live-frame-info">
              {connected && lab.ready
                ? `${lab.video.current?.videoWidth} × ${lab.video.current?.videoHeight} decoded px`
                : "No decoded camera frame"}
            </span>
            <span>{modeLabel}</span>
            {(lab.error || transferError) && (
              <span id="live-error" className="error">
                {lab.error || transferError}
              </span>
            )}
            {lab.note && <span id="live-note">{lab.note}</span>}
          </div>
        </div>
        <aside className="lab-side" hidden={!sideOpen}>
          <div className="lab-side-tabs">
            <button
              id="lab-controls-tab"
              aria-pressed={sideTab === "controls"}
              onClick={() => setSideTab("controls")}
            >
              Controls
            </button>
            <button
              id="lab-inspector-tab"
              aria-pressed={sideTab === "inspector"}
              onClick={() => setSideTab("inspector")}
            >
              Region inspector
            </button>
          </div>
          <div className="lab-side-scroll" hidden={sideTab !== "controls"}>
            {mode === "observation" && (
              <div className="lab-observe-controls">
                <ImageAdjustments
                  live
                  recipe={recipe}
                  onChange={setRecipe}
                  compare={comparison}
                  onCompare={setComparison}
                />
                <h2>Observation</h2>
                <p>
                  Original camera feed. Capture an image for manual measurements
                  or select Segment / Track.
                </p>
                <button
                  id="start-live-segmentation"
                  className="primary"
                  disabled={
                    !connected ||
                    !lab.ready ||
                    !supportsLocalEngine(window.location)
                  }
                  onClick={() => {
                    setMode("segmentation");
                    setSegmentSource("live");
                    setSegCommand((n) => n + 1);
                  }}
                >
                  Start Live Segmentation
                </button>
                <Link className="button" to="/workspace">
                  Manual measurement workspace
                </Link>
              </div>
            )}
            <div hidden={mode !== "segmentation" || segmentSource !== "live"}>
              <LiveSegmentation
                active={
                  active && mode === "segmentation" && segmentSource === "live"
                }
                connected={connected}
                ready={lab.ready && !lab.muted && !lab.applying}
                video={lab.video}
                overlay={segmentationOverlay}
                command={segCommand}
                onLockChange={setSegLocked}
                slots={slots}
                onInspect={() => {
                  setSideOpen(true);
                  setSideTab("inspector");
                }}
              />
            </div>
            <div
              hidden={mode !== "segmentation" || segmentSource !== "snapshot"}
            >
              <CellSegmentation
                active={
                  active &&
                  mode === "segmentation" &&
                  segmentSource === "snapshot"
                }
                still={lab.still}
                slots={snapshotSlots}
                onInspect={() => {
                  setSideOpen(true);
                  setSideTab("inspector");
                }}
              />
            </div>
            <div hidden={mode !== "tracking"}>
              <LiveTracking
                active={active && mode === "tracking"}
                video={lab.video}
                overlay={trackingOverlay}
                connected={connected}
                ready={lab.ready && !lab.muted && !lab.applying}
                diagnostics={lab.diagnostics}
                onLockChange={setTrackingLocked}
                slots={trackSlots}
                onInspect={() => {
                  setSideOpen(true);
                  setSideTab("inspector");
                }}
                onSource={setTrackingSource}
              />
            </div>
          </div>
          <div
            ref={slotRefs.inspector}
            className="lab-side-scroll"
            hidden={sideTab !== "inspector"}
          />
        </aside>
      </div>
      <section className="lab-drawer" aria-label="Scientific results drawer">
        <div
          className="lab-drawer-resizer"
          role="separator"
          tabIndex={0}
          aria-label="Resize results drawer"
          aria-orientation="horizontal"
          aria-valuemin={110}
          aria-valuemax={Math.round(window.innerHeight * 0.55)}
          aria-valuenow={Math.round(drawerHeight)}
          onPointerDown={resizeDrawer}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              setDrawerHeight((h) =>
                Math.max(
                  110,
                  Math.min(
                    window.innerHeight * 0.55,
                    h + (e.key === "ArrowUp" ? 24 : -24),
                  ),
                ),
              );
            }
          }}
        />
        <div className="lab-drawer-bar">
          <button
            id="lab-drawer-toggle"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((x) => !x)}
          >
            {drawerOpen ? "Collapse" : "Results"}
          </button>
          <div role="group" aria-label="Results view">
            {["measurements", "analysis", "captures", "diagnostics"].map(
              (tab) => (
                <button
                  key={tab}
                  id={`lab-drawer-${tab}`}
                  aria-pressed={drawerTab === tab}
                  onClick={() => {
                    setDrawerTab(tab);
                    setDrawerOpen(true);
                  }}
                >
                  {tab[0].toUpperCase() + tab.slice(1)}
                </button>
              ),
            )}
          </div>
          <details className="lab-export-menu">
            <summary>Export</summary>
            <div
              className="lab-export-options"
              role="group"
              aria-label="Available exports"
            >
              <div ref={slotRefs.exports} />
              {lab.still && (
                <>
                  <button
                    id="live-download-still"
                    onClick={() =>
                      download(lab.still.blob, frameName, "image/png")
                    }
                  >
                    Download PNG
                  </button>
                  <button
                    id="live-still-metadata"
                    onClick={() =>
                      download(
                        JSON.stringify(lab.still.metadata, null, 2),
                        frameName + ".json",
                        "application/json",
                      )
                    }
                  >
                    Capture metadata
                  </button>
                </>
              )}
              {lab.clip && (
                <>
                  <button
                    id="live-download-clip"
                    onClick={() =>
                      download(
                        lab.clip.blob,
                        clipName,
                        lab.clip.mimeType || "application/octet-stream",
                      )
                    }
                  >
                    Download video
                  </button>
                  <button
                    id="live-clip-metadata"
                    onClick={() =>
                      download(
                        JSON.stringify(lab.clip.metadata, null, 2),
                        clipName + ".json",
                        "application/json",
                      )
                    }
                  >
                    Recording metadata
                  </button>
                </>
              )}
            </div>
          </details>
        </div>
        <div className="lab-drawer-content" hidden={!drawerOpen}>
          <div
            ref={slotRefs.measurements}
            hidden={drawerTab !== "measurements"}
          />
          <div ref={slotRefs.analysis} hidden={drawerTab !== "analysis"} />
          <div hidden={drawerTab !== "captures"}>
            <section className="panel live-captures">
              <h2>Acquisition tray</h2>
              <p className="fine">
                Latest still and latest clip stay in this tab’s memory. Download
                before closing or replacing them. Frames use the decoded video
                dimensions, not the CSS preview size or a claimed sensor
                maximum.
              </p>
              <div className="capture-grid">
                <article>
                  <h3>Still frame</h3>
                  {lab.still ? (
                    <>
                      <img
                        id="live-still-preview"
                        src={stillURL || undefined}
                        alt="Most recently captured camera frame"
                      />
                      <p id="live-still-info" className="mono">
                        {lab.still.width} × {lab.still.height} px · PNG ·{" "}
                        {(lab.still.blob.size / 1048576).toFixed(2)} MiB
                      </p>
                      <p className="fine">
                        {lab.still.metadata.captured_at} · Browser wall-clock
                        time
                      </p>
                      <div className="button-row">
                        <button
                          id="live-transfer"
                          className="primary"
                          onClick={transfer}
                          disabled={
                            transferring ||
                            lab.still.blob.size > LIMITS.uploadBytes
                          }
                        >
                          {transferring ? "Opening…" : "Open for measurement"}
                        </button>

                        <button
                          id="live-discard-still"
                          onClick={lab.clearStill}
                        >
                          Discard still
                        </button>
                      </div>
                      {lab.still.blob.size > LIMITS.uploadBytes && (
                        <p className="fine">
                          This full-size PNG exceeds the measurement workspace’s
                          20 MB input limit. Download it; it has not been
                          resized or transferred.
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="empty">No still captured.</p>
                  )}
                </article>
                <article>
                  <h3>Video clip</h3>
                  {lab.clip ? (
                    <>
                      <video
                        id="live-clip-preview"
                        src={clipURL || undefined}
                        controls
                        preload="metadata"
                        playsInline
                        aria-label="Recorded local video clip"
                      />
                      <p className="mono">
                        {lab.clip.mimeType || "MIME type not reported"} ·{" "}
                        {(lab.clip.blob.size / 1048576).toFixed(2)} MiB
                      </p>
                      <p className="fine">
                        A browser recording, not a validated scientific time
                        series. It may have variable timing or dropped frames.
                      </p>
                      <div className="button-row">
                        <button id="live-discard-clip" onClick={lab.clearClip}>
                          Discard clip
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="empty">No recorded clip.</p>
                  )}
                </article>
              </div>
            </section>
          </div>
          <div hidden={drawerTab !== "diagnostics"}>
            <div ref={slotRefs.diagnostics} />
            <section className="panel live-diagnostics">
              <h2>Camera diagnostics</h2>
              <p>
                No microscope magnification, physical scale or measured frame
                rate is inferred. Device identifiers are omitted from metadata.
                Capabilities describe browser/driver reports; not every
                combination is supported.
              </p>
              <div className="diagnostic-grid">
                <div>
                  <h3>Reported active settings</h3>
                  <pre
                    id="live-settings"
                    tabIndex={0}
                    aria-label="Reported active camera settings"
                  >
                    {lab.diagnostics
                      ? JSON.stringify(lab.diagnostics.settings, null, 2)
                      : "Start a camera to inspect its reported settings."}
                  </pre>
                  <p className="fine">
                    If frameRate is exposed, it is the track’s reported
                    setting—not an independently measured acquisition rate.
                    Hardware-trigger timing and scientific frame timestamps are
                    not available here.
                  </p>
                </div>
                <div>
                  <h3>Reported device capabilities</h3>
                  <pre
                    id="live-capabilities"
                    tabIndex={0}
                    aria-label="Reported camera capabilities"
                  >
                    {lab.diagnostics
                      ? lab.diagnostics.capabilities
                        ? JSON.stringify(lab.diagnostics.capabilities, null, 2)
                        : "getCapabilities() is not exposed by this browser."
                      : "No active video track."}
                  </pre>
                </div>
              </div>
              <details>
                <summary>Browser constraints and active requests</summary>
                <pre
                  id="live-supported"
                  tabIndex={0}
                  aria-label="Supported browser constraints"
                >
                  {JSON.stringify(lab.supported, null, 2)}
                </pre>
                <pre>
                  {lab.diagnostics
                    ? JSON.stringify(lab.diagnostics.constraints, null, 2)
                    : "No active constraints."}
                </pre>
              </details>
              <p className="fine">
                Calibration must be established for the captured image in
                Research Workspace. Experimental OpenCV contour tracking has
                separate optional video calibration above. AI segmentation,
                validated biological tracking and time-lapse acquisition remain
                future work.
              </p>
            </section>
            <p id="live-record-state" className="fine">
              {lab.recordState === "recording"
                ? "Recording locally in memory."
                : lab.recordState === "finishing"
                  ? "Waiting for final video bytes."
                  : "Recording idle."}{" "}
              Safety stop: 10 minutes / approximately 128 MiB. No audio.
            </p>
          </div>
        </div>
      </section>
      <LabDialog
        id="lab-camera-dialog"
        title="Camera settings"
        open={dialog === "camera"}
        onClose={() => setDialog(null)}
      >
        <button
          id="live-refresh"
          onClick={lab.refresh}
          disabled={!lab.available}
        >
          Refresh devices
        </button>
        <details className="live-requests">
          <summary>Request video settings</summary>
          <p className="fine">
            Optional ideal requests. The camera may negotiate different values;
            inspect the reported settings. Blank fields use browser defaults.
            These values do not set physical calibration.
          </p>
          {["width", "height", "frameRate"].map((key) => (
            <label key={key}>
              {key === "frameRate"
                ? "Frame-rate request (frames/s)"
                : `Requested ${key} (px)`}
              <input
                id={`live-${key}`}
                type="number"
                min="0"
                step={key === "frameRate" ? "any" : "1"}
                value={lab.fields[key]}
                disabled={
                  !lab.supported[key] ||
                  busy ||
                  recording ||
                  lab.applying ||
                  trackingLocked ||
                  segLocked
                }
                placeholder="Browser default"
                onChange={(event) =>
                  lab.setFields((previous) => ({
                    ...previous,
                    [key]: event.target.value,
                  }))
                }
              />
            </label>
          ))}
          <button
            id="live-apply"
            onClick={lab.applySettings}
            disabled={
              !connected ||
              recording ||
              lab.applying ||
              trackingLocked ||
              segLocked
            }
          >
            {lab.applying ? "Applying…" : "Apply to active camera"}
          </button>
        </details>
        <label>
          Recording format
          <select
            id="live-format"
            value={lab.mimeType}
            onChange={(event) => lab.setMimeType(event.target.value)}
            disabled={recording}
          >
            <option value="">Browser default</option>
            {lab.formats.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>
        <p className="fine">
          Reported settings are not measured scientific acquisition rates. See
          Diagnostics for device capabilities. Camera permission does not
          authorize cloud uploads.
        </p>
      </LabDialog>
      <LabDialog
        id="lab-calibration-dialog"
        title="Calibration"
        open={dialog === "calibration"}
        onClose={() => setDialog(null)}
      >
        <p>
          Assign an isotropic scale for this original image/video setup and
          provide its source. Magnification is not calibration.
        </p>
        <div ref={slotRefs.calibration} />
        {mode === "observation" && (
          <p>
            Calibrate captured images in the manual measurement workspace, or
            select Segment / Track to assign processing-specific calibration.
          </p>
        )}
      </LabDialog>
      <LabDialog
        title="Live Lab guidance"
        open={dialog === "help"}
        onClose={() => setDialog(null)}
      >
        <p>
          Experimental candidates require independent review. Observation is an
          unchanged camera preview; Segment proposes masks; Track associates
          thresholded objects. Neither mode identifies biological types or
          establishes validated motility.
        </p>
        <p>
          Live watershed needs this local frontend and the Python engine from
          the same checkout. Use Start-Peer.ps1 or run local_engine/server.py.
          Public hosting does not connect to this API. No images are sent to a
          cloud service.
        </p>
        <p>
          Leaving Live Lab or hiding the tab stops the camera and finishes
          recording. Originals and exports stay local. Download before resetting
          or closing.
        </p>
        <a href="./docs/LIVE_SEGMENTATION.md" target="_blank" rel="noreferrer">
          Processing methods and study guide
        </a>
      </LabDialog>
    </section>
  );
}
