import test from "node:test";
import assert from "node:assert/strict";
import {
  cameraConstraints,
  recordingTypes,
  mediaError,
  trackDiagnostics,
  captureFrame,
  stopTracks,
  beginRecording,
  mediaExtension,
  captureSource,
} from "./live-media.js";

test("camera constraints request video only and preserve exact device plus ideal settings", () => {
  assert.deepEqual(cameraConstraints("", {}, {}), {
    audio: false,
    video: true,
  });
  assert.deepEqual(
    cameraConstraints(
      "device-a",
      { width: "1280", height: "720", frameRate: "29.97" },
      { width: true, height: true, frameRate: true },
    ),
    {
      audio: false,
      video: {
        deviceId: { exact: "device-a" },
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 29.97 },
      },
    },
  );
});
test("invalid, unsupported and excessive frame requests fail explicitly", () => {
  for (const width of ["0", "-2", "NaN", "1.2", "40000"])
    assert.throws(() => cameraConstraints("", { width }, { width: true }));
  assert.throws(
    () => cameraConstraints("", { width: "640" }, {}),
    /does not expose/,
  );
  assert.throws(
    () =>
      cameraConstraints(
        "",
        { width: "10000", height: "10000" },
        { width: true, height: true },
      ),
    /40 MP/,
  );
});
test("reported camera diagnostics omit identifiers and handle missing capability API", () => {
  const diagnostics = trackDiagnostics({
    label: "Synthetic test camera",
    readyState: "live",
    muted: false,
    getSettings: () => ({
      deviceId: "private",
      groupId: "private",
      width: 640,
      frameRate: 30,
    }),
    getConstraints: () => ({
      deviceId: { exact: "private" },
      width: { ideal: 640 },
    }),
  });
  assert.deepEqual(diagnostics.settings, { width: 640, frameRate: 30 });
  assert.equal(diagnostics.capabilities, null);
  assert.equal("deviceId" in diagnostics.constraints, false);
  assert.equal(
    trackDiagnostics({
      getCapabilities: () => {
        throw new Error();
      },
    }).capabilities,
    null,
  );
});
test("device errors have actionable messages without exposing browser internals", () => {
  for (const name of [
    "NotAllowedError",
    "NotFoundError",
    "NotReadableError",
    "OverconstrainedError",
    "SecurityError",
    "AbortError",
    "TypeError",
  ])
    assert.ok(mediaError({ name }).length > 30);
  assert.equal(
    mediaError(new Error("Custom operation failed")),
    "Custom operation failed",
  );
});
test("format probing handles unsupported types and uses honest file extensions", () => {
  assert.deepEqual(
    recordingTypes({ isTypeSupported: (type) => type === "video/mp4" }),
    ["video/mp4"],
  );
  assert.deepEqual(
    recordingTypes({
      isTypeSupported: () => {
        throw new Error();
      },
    }),
    [],
  );
  assert.equal(mediaExtension("video/webm;codecs=vp8"), "webm");
  assert.equal(mediaExtension("video/mp4"), "mp4");
  assert.equal(mediaExtension("unknown/type"), "bin");
});
test("stopTracks releases every returned track", () => {
  let stopped = 0;
  stopTracks({
    getTracks: () => [{ stop: () => stopped++ }, { stop: () => stopped++ }],
  });
  assert.equal(stopped, 2);
  stopTracks(null);
});
test("still capture uses decoded video dimensions rather than CSS display size", async () => {
  const video = {
    readyState: 2,
    videoWidth: 1280,
    videoHeight: 720,
    clientWidth: 200,
    clientHeight: 100,
  };
  let drawn;
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      drawImage: (...args) => {
        drawn = args;
        assert.equal(canvas.width, 1280);
        assert.equal(canvas.height, 720);
      },
    }),
    toBlob: (callback) =>
      callback(new Blob(["synthetic bytes"], { type: "image/png" })),
  };
  const result = await captureFrame(video, () => canvas);
  assert.equal(result.width, 1280);
  assert.equal(result.height, 720);
  assert.deepEqual(drawn, [video, 0, 0, 1280, 720]);
  assert.equal(canvas.width, 0);
});
test("still capture rejects absent frames and failed encoding", async () => {
  await assert.rejects(captureFrame({ readyState: 1 }), /decoded/);
  await assert.rejects(
    captureFrame({ readyState: 2, videoWidth: 0, videoHeight: 10 }),
    /dimensions/,
  );
  const canvas = {
    getContext: () => ({ drawImage() {} }),
    toBlob: (callback) => callback(null),
  };
  await assert.rejects(
    captureFrame(
      { readyState: 2, videoWidth: 2, videoHeight: 2 },
      () => canvas,
    ),
    /encode/,
  );
  assert.equal(canvas.width, 0);
});
class FakeRecorder extends EventTarget {
  static isTypeSupported(type) {
    return type === "video/webm";
  }
  constructor(stream, options) {
    super();
    this.stream = stream;
    this.mimeType = options?.mimeType || "video/webm";
    this.state = "inactive";
    this.stops = 0;
  }
  start(timeslice) {
    this.state = "recording";
    this.timeslice = timeslice;
  }
  data(value) {
    this.dispatchEvent(
      Object.assign(new Event("dataavailable"), {
        data: new Blob([value], { type: this.mimeType }),
      }),
    );
  }
  stop() {
    if (this.state === "inactive") throw new Error("Already stopped");
    this.state = "inactive";
    this.stops++;
    queueMicrotask(() => {
      this.data("final");
      this.dispatchEvent(new Event("stop"));
    });
  }
}
test("recording retains final asynchronous data before emitting a downloadable blob", async () => {
  let result,
    finished = 0;
  const session = beginRecording(
    {},
    {
      Recorder: FakeRecorder,
      mimeType: "video/webm",
      onComplete: (value) => (result = value),
      onFinished: () => finished++,
    },
  );
  session.recorder.data("first");
  session.stop();
  session.stop();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await result.blob.text(), "firstfinal");
  assert.equal(result.mimeType, "video/webm");
  assert.equal(session.recorder.stops, 1);
  assert.equal(finished, 1);
});
test("recording safety threshold stops once while retaining final bytes", async () => {
  let result,
    limits = 0;
  const session = beginRecording(
    {},
    {
      Recorder: FakeRecorder,
      maxBytes: 4,
      onLimit: () => limits++,
      onComplete: (value) => (result = value),
    },
  );
  session.recorder.data("1234");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(limits, 1);
  assert.equal(result.limited, true);
  assert.equal(await result.blob.text(), "1234final");
});
test("disposed recorder ignores late events and unsupported formats fail before recording", async () => {
  let completed = 0;
  const session = beginRecording(
    {},
    { Recorder: FakeRecorder, onComplete: () => completed++ },
  );
  session.recorder.data("discard");
  session.dispose();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(completed, 0);
  assert.equal(session.recorder.state, "inactive");
  assert.throws(
    () => beginRecording({}, { Recorder: FakeRecorder, mimeType: "video/mp4" }),
    /not supported/,
  );
});
test("still provenance records camera acquisition without magnification or scale claims", () => {
  const source = captureSource({
    captured_at: "2026-11-28T20:00:00.000Z",
    camera_label: "Synthetic test camera",
    width: 640,
    height: 480,
  });
  assert.match(source, /640 × 480/);
  assert.match(source, /no physical calibration inferred/);
  assert.equal(source.includes("magnification"), false);
});
