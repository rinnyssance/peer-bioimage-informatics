import { validateDimensions } from "./core.js";

export const RECORDING_LIMIT = 128 * 1024 * 1024;
export const RECORDING_TYPES = [
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
  "video/mp4",
];
export function recordingTypes(Recorder) {
  return RECORDING_TYPES.filter((type) => {
    try {
      return Boolean(Recorder?.isTypeSupported?.(type));
    } catch {
      return false;
    }
  });
}
export function cameraConstraints(deviceId, fields = {}, supported = {}) {
  const video = deviceId ? { deviceId: { exact: deviceId } } : {};
  for (const key of ["width", "height", "frameRate"]) {
    if (fields[key] === "" || fields[key] == null) continue;
    const value = Number(fields[key]);
    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      (key !== "frameRate" && (!Number.isInteger(value) || value > 32767))
    )
      throw new Error(
        `Enter a positive ${key === "frameRate" ? "frame-rate request" : "whole-number " + key}.`,
      );
    if (!supported[key])
      throw new Error(`The browser does not expose ${key} constraints.`);
    video[key] = { ideal: value };
  }
  if (fields.width && fields.height)
    validateDimensions({
      width: Number(fields.width),
      height: Number(fields.height),
    });
  return { audio: false, video: Object.keys(video).length ? video : true };
}
export function stopTracks(stream) {
  for (const track of stream?.getTracks?.() || []) track.stop();
}
export function mediaError(error) {
  const messages = {
    NotAllowedError:
      "Camera access was denied or blocked. Check this site’s camera permission and any browser or operating-system privacy setting.",
    NotFoundError:
      "No matching video input was found. Connect the camera and check that the operating system exposes it as a video device.",
    NotReadableError:
      "The camera could not be read. Another application, a driver problem or a disconnected device may be responsible.",
    OverconstrainedError:
      "The camera could not satisfy the requested device or settings. Refresh devices or clear the requested settings and retry.",
    SecurityError:
      "The browser blocked camera use in this context. Open Peer on localhost or HTTPS and check site permissions.",
    AbortError:
      "Camera startup was interrupted. Stop and retry when the device is available.",
    TypeError:
      "Camera access is unavailable or the requested settings are invalid. Use localhost or HTTPS in a supported browser.",
  };
  return (
    messages[error?.name] ||
    error?.message ||
    "The camera operation failed. Stop, check the connection and retry."
  );
}
export function trackDiagnostics(track) {
  const read = (method) => {
    try {
      const { deviceId, groupId, ...rest } = track?.[method]?.() || {};
      return rest;
    } catch {
      return null;
    }
  };
  return {
    label: track?.label || "Camera label not exposed",
    settings: read("getSettings"),
    capabilities:
      typeof track?.getCapabilities === "function"
        ? read("getCapabilities")
        : null,
    constraints: read("getConstraints"),
    readyState: track?.readyState ?? "unknown",
    muted: track?.muted ?? null,
  };
}
export function mediaExtension(type) {
  return (
    {
      "video/webm": "webm",
      "video/mp4": "mp4",
      "video/ogg": "ogv",
      "image/png": "png",
    }[type.split(";")[0].trim()] || "bin"
  );
}
export function captureSource(metadata) {
  return `Peer Live Lab still; ${metadata.captured_at}; camera: ${String(metadata.camera_label).slice(0, 160)}; ${metadata.width} × ${metadata.height} browser video pixels; no physical calibration inferred.`;
}
export async function captureFrame(
  video,
  createCanvas = () => document.createElement("canvas"),
) {
  if (!video || video.readyState < 2)
    throw new Error("Wait for a decoded video frame before capturing.");
  const width = video.videoWidth,
    height = video.videoHeight;
  validateDimensions({ width, height });
  const canvas = createCanvas();
  canvas.width = width;
  canvas.height = height;
  try {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("A canvas context is unavailable.");
    context.drawImage(video, 0, 0, width, height);
    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob(
        (value) =>
          value
            ? resolve(value)
            : reject(new Error("The browser could not encode this frame.")),
        "image/png",
      ),
    );
    return { blob, width, height };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

// Small event-driven adapter: no application state, remote service or model code.
export function beginRecording(
  stream,
  {
    Recorder = globalThis.MediaRecorder,
    mimeType = "",
    onComplete,
    onError,
    onFinished,
    onLimit,
    maxBytes = RECORDING_LIMIT,
  },
) {
  if (typeof Recorder !== "function")
    throw new Error(
      "Video recording is unavailable in this browser. Still capture remains available.",
    );
  if (mimeType && !Recorder.isTypeSupported?.(mimeType))
    throw new Error(
      "The selected recording format is not supported. Choose another format.",
    );
  const recorder = new Recorder(stream, mimeType ? { mimeType } : undefined);
  let chunks = [],
    bytes = 0,
    disposed = false,
    limited = false;
  const stop = () => {
    if (recorder.state !== "inactive") recorder.stop();
  };
  const data = (event) => {
    if (disposed || !event.data?.size) return;
    chunks.push(event.data);
    bytes += event.data.size;
    if (bytes >= maxBytes && !limited) {
      limited = true;
      onLimit?.();
      stop();
    }
  };
  const error = (event) => {
    if (!disposed)
      onError?.(
        event.error ||
          new Error(
            "The browser recorder reported an error. The clip may be incomplete.",
          ),
      );
  };
  const cleanup = () => {
    recorder.removeEventListener("dataavailable", data);
    recorder.removeEventListener("stop", finished);
    recorder.removeEventListener("error", error);
  };
  const finished = () => {
    try {
      if (!disposed) {
        const type =
          recorder.mimeType || chunks.find((chunk) => chunk.type)?.type || "";
        const blob = new Blob(chunks, { type });
        if (blob.size) onComplete?.({ blob, mimeType: type, limited });
        else
          onError?.(
            new Error(
              "No video bytes were recorded. Try a longer recording or another supported format.",
            ),
          );
      }
    } finally {
      chunks = [];
      cleanup();
      if (!disposed) onFinished?.();
    }
  };
  recorder.addEventListener("dataavailable", data);
  recorder.addEventListener("stop", finished);
  recorder.addEventListener("error", error);
  try {
    recorder.start(1000);
  } catch (failure) {
    cleanup();
    throw failure;
  }
  return {
    recorder,
    stop,
    dispose() {
      disposed = true;
      try {
        stop();
      } finally {
        chunks = [];
        cleanup();
      }
    },
  };
}
