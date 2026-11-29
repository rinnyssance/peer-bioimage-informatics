import React, { useState, useRef } from "react";
import LiveTracking from "./LiveTracking.jsx";
import CellSegmentation from "./CellSegmentation.jsx";
import { Link } from "react-router-dom";
import { useLiveLab, useObjectURL } from "../hooks/useLiveLab.js";
import { captureSource, mediaExtension } from "../live-media.js";
import { download } from "../browser-io.js";
import { LIMITS } from "../session-limits.js";
import { Icon } from "./InterfaceElements.jsx";
import {
  RELEASE_VERSION,
  RELEASE_LABEL,
  supportsLocalEngine,
} from "../runtime-mode.js";

const stamp = (value) => value.replace(/[:.]/g, "-");
export default function LiveLab({ active, onTransfer, transferring }) {
  const trackingOverlay = useRef(null);
  const [trackingLocked, setTrackingLocked] = useState(false);
  const lab = useLiveLab(active),
    stillURL = useObjectURL(lab.still?.blob),
    clipURL = useObjectURL(lab.clip?.blob);
  const [transferError, setTransferError] = useState("");
  const connected = lab.status === "streaming",
    busy = lab.status === "requesting";
  const recording = lab.recordState !== "idle";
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
    } catch (error) {
      setTransferError(error.message);
    }
  }
  return (
    <section id="live" className="view live-lab" hidden={!active}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">LIVE LAB / LOCAL ACQUISITION</div>
          <p id="peer-build" className="fine">
            {supportsLocalEngine(window.location) ? "Peer Local" : "Peer Web"} ·
            v{RELEASE_VERSION} · {RELEASE_LABEL}
          </p>
          <h1>Life, in view.</h1>
          <button
            id="open-still-segmentation"
            onClick={() =>
              document
                .getElementById("seg-heading")
                ?.scrollIntoView({ block: "start" })
            }
          >
            Segment a still frame
          </button>
          <p>
            Connect a browser-visible camera. Preserve a frame, then measure
            with context.
          </p>
        </div>
        <Link className="button" to="/workspace">
          Measurement workspace
        </Link>
      </div>
      <div className="live-layout">
        <aside className="live-controls panel">
          <div className="panel-heading">
            <h2>Video input</h2>
            <Icon name="camera" />
          </div>
          <p className="fine">
            A microscope is compatible only if its camera is exposed to this
            browser as a video input. No instrument connection is assumed.
          </p>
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
          <p id="live-devices-count" className="fine">
            {lab.devices === null
              ? "Devices have not been enumerated."
              : `${lab.devices.length} video input${lab.devices.length === 1 ? "" : "s"} exposed by the browser.`}{" "}
            Labels may appear after permission is granted.
          </p>
          <div className="button-row">
            <button
              id="live-refresh"
              onClick={lab.refresh}
              disabled={!lab.available}
            >
              Refresh devices
            </button>
            <button
              id="live-start"
              className="primary"
              onClick={lab.start}
              disabled={!lab.available || connected || busy || recording}
            >
              Start camera
            </button>
            <button
              id="live-stop"
              onClick={lab.stop}
              disabled={!connected && !busy}
            >
              {busy ? "Cancel request" : "Stop camera"}
            </button>
          </div>
          <details className="live-requests">
            <summary>Request video settings</summary>
            <p className="fine">
              Optional ideal requests. The camera may negotiate different
              values; inspect the reported settings. Blank fields use browser
              defaults. These values do not set physical calibration.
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
                    trackingLocked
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
                !connected || recording || lab.applying || trackingLocked
              }
            >
              {lab.applying ? "Applying…" : "Apply to active camera"}
            </button>
          </details>
          <div className="live-safety">
            <strong>Local by design</strong>
            <p>
              No audio is requested. Leaving Live Lab or hiding the tab stops
              the camera and finishes any recording. Nothing is automatically
              downloaded or uploaded.
            </p>
            <p>
              A cancelled permission request may still need dismissal in the
              browser. Any stream that arrives after cancellation is immediately
              stopped.
            </p>
          </div>
        </aside>
        <div className="live-main">
          <section className="panel live-preview">
            <div className="section-heading">
              <h2>Live preview</h2>
              <span id="live-status" className="badge" role="status">
                {busy
                  ? "REQUESTING PERMISSION"
                  : connected
                    ? lab.muted
                      ? "CAMERA MUTED"
                      : lab.ready
                        ? "VIDEO STREAM ACTIVE"
                        : "WAITING FOR FRAME"
                    : lab.status === "error"
                      ? "CONNECTION ERROR"
                      : "CAMERA STOPPED"}
              </span>
            </div>
            <div className="live-video-stage">
              <video
                id="live-video"
                ref={lab.video}
                autoPlay
                muted
                playsInline
                onLoadedData={lab.frameReady}
                onResize={lab.refreshDiagnostics}
                aria-label="Live camera preview"
              />
              <canvas
                ref={trackingOverlay}
                className="tracking-overlay"
                aria-hidden="true"
              />
              {!connected && (
                <div className="live-placeholder">
                  <Icon name="camera" size={46} />
                  <strong>
                    {busy
                      ? "Waiting for browser permission."
                      : "Your next observation starts here."}
                  </strong>
                  <span>
                    {lab.available
                      ? "Choose a video input and start the camera."
                      : "Camera APIs require localhost or HTTPS and a supported browser."}
                  </span>
                </div>
              )}
            </div>
            <p id="live-frame-info" className="mono fine">
              {connected && lab.ready
                ? `${lab.video.current?.videoWidth || "—"} × ${lab.video.current?.videoHeight || "—"} decoded video pixels`
                : "No decoded live frame available."}{" "}
              · No physical calibration assigned
            </p>
            <div className="live-actions">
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
              <button
                id="live-record"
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
                onClick={lab.stopRecording}
                disabled={lab.recordState !== "recording"}
              >
                {lab.recordState === "finishing"
                  ? "Finishing clip…"
                  : "Stop recording"}
              </button>
            </div>
            <p id="live-record-state" className="fine" role="status">
              {lab.recordState === "recording"
                ? "Recording locally in memory."
                : lab.recordState === "finishing"
                  ? "Waiting for final video bytes."
                  : typeof MediaRecorder === "undefined"
                    ? "MediaRecorder is unavailable; still capture can still work."
                    : "Recording idle."}{" "}
              Safety stop at 10 minutes or approximately 128 MiB; chunks may
              exceed the byte threshold. Download/discard the previous clip
              before recording another.
            </p>
          </section>
          <LiveTracking
            active={active}
            video={lab.video}
            overlay={trackingOverlay}
            connected={connected}
            ready={lab.ready && !lab.muted && !lab.applying}
            diagnostics={lab.diagnostics}
            onLockChange={setTrackingLocked}
          />
          <CellSegmentation active={active} still={lab.still} />
          {(lab.error || transferError) && (
            <p id="live-error" className="callout error" role="alert">
              {lab.error || transferError}
            </p>
          )}
          {lab.note && (
            <p id="live-note" className="callout" role="status">
              {lab.note}
            </p>
          )}
          {!lab.secure && (
            <p className="callout error">
              This is not a secure browser context. Use a local server on
              localhost or HTTPS. No camera request will be made here.
            </p>
          )}
          <section className="panel live-captures">
            <h2>Acquisition tray</h2>
            <p className="fine">
              Latest still and latest clip stay in this tab’s memory. Download
              before closing or replacing them. Frames use the decoded video
              dimensions, not the CSS preview size or a claimed sensor maximum.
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
                      {lab.still.metadata.captured_at} · Browser wall-clock time
                    </p>
                    <div className="button-row">
                      <button
                        id="live-download-still"
                        onClick={() =>
                          download(lab.still.blob, frameName, "image/png")
                        }
                      >
                        Download PNG
                      </button>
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
                      <button id="live-discard-still" onClick={lab.clearStill}>
                        Discard still
                      </button>
                    </div>
                    {lab.still.blob.size > LIMITS.uploadBytes && (
                      <p className="fine">
                        This full-size PNG exceeds the measurement workspace’s
                        20 MB input limit. Download it; it has not been resized
                        or transferred.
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
          <section className="panel live-diagnostics">
            <h2>Camera diagnostics</h2>
            <p>
              No microscope magnification, physical scale or measured frame rate
              is inferred. Device identifiers are omitted from metadata.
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
              Calibration must be established for the captured image in Research
              Workspace. Experimental OpenCV contour tracking has separate
              optional video calibration above. AI segmentation, validated
              biological tracking and time-lapse acquisition remain future work.
            </p>
          </section>
        </div>
      </div>
    </section>
  );
}
