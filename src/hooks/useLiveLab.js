import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  beginRecording,
  cameraConstraints,
  captureFrame,
  mediaError,
  recordingTypes,
  stopTracks,
  trackDiagnostics,
} from "../live-media.js";

export function useObjectURL(blob) {
  const [url, setURL] = useState(null);
  useEffect(() => {
    if (!blob) {
      setURL(null);
      return;
    }
    const next = URL.createObjectURL(blob);
    setURL(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

export function useLiveLab(active) {
  const video = useRef(null),
    stream = useRef(null),
    session = useRef(null);
  const generation = useRef(0),
    discovery = useRef(0),
    mounted = useRef(false),
    enabled = useRef(active),
    detachTrack = useRef(() => {});
  enabled.current = active;
  const [devices, setDevices] = useState(null),
    [selected, setSelected] = useState("");
  const [status, setStatus] = useState("idle"),
    [error, setError] = useState(""),
    [note, setNote] = useState("");
  const [diagnostics, setDiagnostics] = useState(null),
    [ready, setReady] = useState(false),
    [muted, setMuted] = useState(false);
  const [fields, setFields] = useState({
      width: "",
      height: "",
      frameRate: "",
    }),
    [applying, setApplying] = useState(false);
  const [still, setStill] = useState(null),
    [clip, setClip] = useState(null),
    [recordState, setRecordState] = useState("idle"),
    [capturing, setCapturing] = useState(false);
  const [mimeType, setMimeType] = useState("");
  const secure = globalThis.isSecureContext === true;
  const available =
    secure && typeof navigator.mediaDevices?.getUserMedia === "function";
  // Browser feature support is stable for this mounted workspace. Do not
  // repeatedly probe native media/codec APIs when measurement state changes.
  const supported = useMemo(() => {try{return navigator.mediaDevices?.getSupportedConstraints?.() || {};}catch{return {};}}, []);
  const formats = useMemo(() => recordingTypes(globalThis.MediaRecorder), []);
  const updateDiagnostics = useCallback(() => {
    const track = stream.current?.getVideoTracks()[0];
    if (track && mounted.current) {
      setDiagnostics(trackDiagnostics(track));
      setMuted(track.muted);
    }
  }, []);
  const stopRecording = useCallback(() => {
    if (!session.current || session.current.recorder.state === "inactive")
      return;
    if (mounted.current) setRecordState("finishing");
    try {
      session.current.stop();
    } catch (failure) {
      if (mounted.current) {
        setError(mediaError(failure));
        setRecordState("idle");
      }
    }
  }, []);
  const stop = useCallback(() => {
    generation.current++;
    detachTrack.current();
    detachTrack.current = () => {};
    stopRecording();
    const current = stream.current;
    stream.current = null;
    stopTracks(current);
    if (video.current) {
      video.current.pause();
      video.current.srcObject = null;
    }
    if (mounted.current) {
      setStatus("idle");
      setReady(false);
      setMuted(false);
      setDiagnostics(null);
      setApplying(false);
    }
  }, [stopRecording]);
  const refresh = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices || !enabled.current) return;
    const token = ++discovery.current;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      if (mounted.current && enabled.current && token === discovery.current)
        setDevices(list.filter((device) => device.kind === "videoinput"));
    } catch (failure) {
      if (mounted.current && enabled.current && token === discovery.current)
        setError(mediaError(failure));
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      discovery.current++;
      stop();
      session.current?.dispose();
      session.current = null;
    };
  }, [stop]);
  useEffect(() => {
    if (!active) {
      stop();
      return;
    }
    refresh();
    const devicesAPI = navigator.mediaDevices;
    const leave = () => stop();
    devicesAPI?.addEventListener?.("devicechange", refresh);
    window.addEventListener("pagehide", leave);
    const hidden = () => {
      if (document.hidden) {
        stop();
        setNote(
          "Camera stopped because the page was hidden. Start again when ready.",
        );
      }
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      discovery.current++;
      devicesAPI?.removeEventListener?.("devicechange", refresh);
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", hidden);
      stop();
    };
  }, [active, refresh, stop]);
  async function start() {
    if (!available || !enabled.current) {
      setError(
        "Use localhost or HTTPS in a browser with camera support. No camera has been started.",
      );
      return;
    }
    stop();
    setError("");
    setNote("");
    setStatus("requesting");
    const token = ++generation.current;
    let next;
    try {
      next = await navigator.mediaDevices.getUserMedia(
        cameraConstraints(selected, fields, supported),
      );
      if (
        !mounted.current ||
        !enabled.current ||
        token !== generation.current
      ) {
        stopTracks(next);
        return;
      }
      const track = next.getVideoTracks()[0];
      if (!track || track.readyState !== "live")
        throw new Error("The device returned no live video track.");
      stream.current = next;
      const ended = () => {
        stop();
        if (mounted.current) {
          setError(
            "The video track ended or the camera disconnected. Check the connection and restart.",
          );
          setStatus("error");
        }
      };
      const mute = () => {
        updateDiagnostics();
      };
      track.addEventListener("ended", ended);
      track.addEventListener("mute", mute);
      track.addEventListener("unmute", mute);
      detachTrack.current = () => {
        track.removeEventListener("ended", ended);
        track.removeEventListener("mute", mute);
        track.removeEventListener("unmute", mute);
      };
      setStatus("streaming");
      updateDiagnostics();
      refresh();
      video.current.srcObject = next;
      await video.current.play();
    } catch (failure) {
      stopTracks(next);
      if (mounted.current && token === generation.current) {
        stop();
        setStatus("error");
        setError(mediaError(failure));
      }
    }
  }
  async function applySettings() {
    const track = stream.current?.getVideoTracks()[0];
    if (!track || session.current || applying) return;
    const token = generation.current;
    setError("");
    setApplying(true);
    try {
      const constraints = cameraConstraints("", fields, supported).video;
      await track.applyConstraints(constraints === true ? {} : constraints);
      if (token === generation.current) updateDiagnostics();
    } catch (failure) {
      if (mounted.current && token === generation.current) {
        setError(mediaError(failure));
        updateDiagnostics();
      }
    } finally {
      if (mounted.current && token === generation.current) setApplying(false);
    }
  }
  async function capture() {
    if (!stream.current || !ready || capturing || muted) return;
    const token = generation.current,
      camera = trackDiagnostics(stream.current.getVideoTracks()[0]);
    setCapturing(true);
    setError("");
    const capturedAt = new Date().toISOString();
    try {
      const result = await captureFrame(video.current);
      if (mounted.current && enabled.current && token === generation.current)
        setStill({
          ...result,
          metadata: {
            schema: "peer-live-capture-v1",
            kind: "still",
            captured_at: capturedAt,
            camera_label: camera.label,
            width: result.width,
            height: result.height,
            mime_type: result.blob.type,
            track_settings: camera.settings,
            track_constraints: camera.constraints,
            physical_calibration: null,
            pixel_format: "Browser-decoded video frame, canvas PNG",
          },
        });
    } catch (failure) {
      if (mounted.current && token === generation.current)
        setError(mediaError(failure));
    } finally {
      if (mounted.current) setCapturing(false);
    }
  }
  function record() {
    if (!stream.current || session.current || clip || !ready || muted) return;
    setError("");
    setNote("");
    const camera = trackDiagnostics(stream.current.getVideoTracks()[0]),
      started = new Date().toISOString(),
      clock = performance.now();
    try {
      session.current = beginRecording(stream.current, {
        mimeType,
        onLimit: () => {
          if (mounted.current) {
            setNote(
              "Recording stopped at the 128 MiB safety threshold. Browser chunk boundaries can make the final file larger.",
            );
            setRecordState("finishing");
          }
        },
        onError: (failure) => {
          if (mounted.current) setError(mediaError(failure));
        },
        onComplete: (result) => {
          if (mounted.current)
            setClip({
              ...result,
              metadata: {
                schema: "peer-live-capture-v1",
                kind: "video",
                started_at: started,
                finished_at: new Date().toISOString(),
                elapsed_browser_ms: Math.round(performance.now() - clock),
                camera_label: camera.label,
                track_settings: camera.settings,
                mime_type: result.mimeType,
                limited: result.limited,
                physical_calibration: null,
              },
            });
        },
        onFinished: () => {
          session.current = null;
          if (mounted.current) setRecordState("idle");
        },
      });
      setRecordState("recording");
    } catch (failure) {
      session.current = null;
      setError(mediaError(failure));
      setRecordState("idle");
    }
  }
  useEffect(() => {
    if (recordState !== "recording") return;
    const timer = setTimeout(
      () => {
        stopRecording();
        setNote("Recording stopped at the 10-minute safety limit.");
      },
      10 * 60 * 1000,
    );
    return () => clearTimeout(timer);
  }, [recordState, stopRecording]);
  return {
    video,
    devices,
    selected,
    setSelected,
    status,
    error,
    note,
    diagnostics,
    ready,
    muted,
    fields,
    setFields,
    applying,
    still,
    clip,
    recordState,
    capturing,
    mimeType,
    setMimeType,
    secure,
    available,
    supported,
    formats,
    start,
    stop,
    refresh,
    applySettings,
    capture,
    record,
    stopRecording,
    clearStill: () => setStill(null),
    clearClip: () => setClip(null),
    frameReady: () => {
      if (stream.current && enabled.current && video.current?.readyState >= 2) {
        setReady(true);
        updateDiagnostics();
      }
    },
    refreshDiagnostics: updateDiagnostics,
  };
}
