import test from "node:test";
import assert from "node:assert/strict";
import {
  CentroidTracker,
  DEFAULT_TRACKING,
  trackingParameters,
  trackingCalibration,
  observationRows,
  trackingCSV,
} from "./tracking.js";
import { detectContours, loadOpenCV } from "./tracking-opencv.js";
import cvModule from "@techstark/opencv-js";
const cv = cvModule instanceof Promise ? await cvModule : cvModule;
if (!cv.Mat)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("OpenCV test initialization timed out")),
      30000,
    );
    cv.onRuntimeInitialized = () => {
      clearTimeout(timer);
      resolve();
    };
  });
test("OpenCV ESM wrapper returns a plain object instead of assimilating its legacy thenable", async () => {
  const loaded = await loadOpenCV();
  assert.equal(loaded.cv, cv);
  assert.equal(loaded.then, undefined);
});
const d = (x, y = 20) => ({ x, y, area: 100, boundary: [] });
test("tracking parameters reject non-finite values, inverted sizes and fractional memory", () => {
  for (const p of [
    { threshold: NaN },
    { minArea: 100, maxArea: 2 },
    { processingWidth: 2 },
    { maxMissed: 1.5 },
    { interval: 0 },
  ])
    assert.throws(() => trackingParameters({ ...DEFAULT_TRACKING, ...p }));
});
test("synthetic independent trajectories retain IDs and exact Euclidean displacement", () => {
  const t = new CentroidTracker({ ...DEFAULT_TRACKING, maxDistance: 15 });
  assert.deepEqual(
    t.update([d(10), d(150)]).map((x) => x.id),
    [1, 2],
  );
  for (let f = 1; f <= 12; f++) {
    const rows = t.update([d(10 + 3 * f, 20 + 4 * f), d(150 + 2 * f)]);
    assert.deepEqual(
      rows.map((x) => x.id),
      [2, 1],
    ); // Sorted by association distance.
    assert.equal(rows.find((x) => x.id === 1).distance_px, 5);
    assert.ok(rows.every((x) => !x.uncertain));
  }
});
test("missed and lost tracks do not fabricate centroids; IDs are never reused", () => {
  const t = new CentroidTracker({ ...DEFAULT_TRACKING, maxMissed: 1 });
  t.update([d(10)]);
  let r = t.update([])[0];
  assert.equal(r.status, "missing");
  assert.equal(r.x, null);
  r = t.update([])[0];
  assert.equal(r.status, "lost");
  assert.equal(r.y, null);
  assert.equal(t.update([d(10)])[0].id, 2);
});
test("competing crossings, merges and gap reacquisition are explicitly uncertain", () => {
  const t = new CentroidTracker(DEFAULT_TRACKING);
  t.update([d(10), d(30)]);
  assert.ok(t.update([d(20)])[0].uncertain);
  const gap = new CentroidTracker(DEFAULT_TRACKING);
  gap.update([d(10)]);
  gap.update([]);
  const r = gap.update([d(12)])[0];
  assert.equal(r.status, "reacquired");
  assert.ok(r.uncertain);
});
test("pause breaks identity continuity and resumed objects get fresh IDs", () => {
  const t = new CentroidTracker(DEFAULT_TRACKING);
  t.update([d(10)]);
  assert.equal(t.breakContinuity()[0].status, "lost");
  assert.equal(t.update([d(10)])[0].id, 2);
});
test("calibration requires provenance and exports scale only when explicitly provided", () => {
  assert.equal(trackingCalibration("", ""), null);
  assert.throws(() => trackingCalibration("1", ""));
  const context = {
    parameters: DEFAULT_TRACKING,
    calibration: trackingCalibration("0.5", "Independent stage micrometer"),
  };
  const r = observationRows(
    [{ ...d(10), id: 1, status: "new", uncertain: false }],
    context,
  )[0];
  assert.equal(r.x_um, 5);
  assert.equal(r.contour_area_um2, 25);
  assert.equal(
    observationRows([{ ...d(10), id: 1 }], { parameters: DEFAULT_TRACKING })[0]
      .x_um,
    null,
  );
});
test("CSV quotes parameter JSON, notes and newlines without losing provenance", () => {
  const csv = trackingCSV([
    {
      source: 'camera,"A"',
      warning: "line\nnext",
      parameters_json: JSON.stringify(DEFAULT_TRACKING),
      x_px: null,
    },
  ]);
  assert.ok(csv.includes('"camera,""A"""'));
  assert.ok(csv.includes('"line\nnext"'));
});
function image(dark = true) {
  const width = 200,
    height = 100,
    data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const object = x >= 30 && x <= 50 && y >= 20 && y <= 40;
      const v = object === dark ? 20 : 230;
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  return { width, height, data };
}
test("real OpenCV finds synthetic contour, centroid and original-coordinate area", () => {
  const r = detectContours(cv, image(), 400, 200, DEFAULT_TRACKING);
  assert.equal(r.length, 1);
  assert.equal(r[0].x, 80);
  assert.equal(r[0].y, 60);
  assert.equal(r[0].area, 1600);
  assert.ok(r[0].boundary.length >= 4);
});
test("real OpenCV polarity, threshold, contrast and area bounds affect detections", () => {
  assert.equal(
    detectContours(cv, image(false), 200, 100, {
      ...DEFAULT_TRACKING,
      darkObjects: false,
    }).length,
    1,
  );
  assert.equal(
    detectContours(cv, image(), 200, 100, { ...DEFAULT_TRACKING, minArea: 500 })
      .length,
    0,
  );
  assert.equal(
    detectContours(cv, image(), 200, 100, {
      ...DEFAULT_TRACKING,
      threshold: 10,
    }).length,
    0,
  );
  assert.equal(
    detectContours(cv, image(), 200, 100, {
      ...DEFAULT_TRACKING,
      contrast: 0.1,
      threshold: 10,
    }).length,
    1,
  );
});
test("candidate and invalid-coordinate limits fail explicitly", () => {
  const t = new CentroidTracker(DEFAULT_TRACKING);
  assert.throws(() => t.update(Array.from({ length: 101 }, (_, i) => d(i))));
  assert.throws(() => t.update([d(NaN)]));
});

test("pinned OpenCV channel selection extracts red without assuming unavailable APIs", () => {
  const data = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  for (let y = 4; y < 10; y++)
    for (let x = 4; x < 10; x++) data[(y * 16 + x) * 4] = 255;
  const image = { width: 16, height: 16, data };
  for (const channel of ["red", "green", "blue", "gray"]) {
    const objects = detectContours(cv, image, 16, 16, {
      ...DEFAULT_TRACKING,
      darkObjects: false,
      channel,
      threshold: 100,
      minArea: 1,
      maxArea: 1000,
      excludeBorder: true,
    });
    assert.equal(objects.length, channel === "red" ? 1 : 0);
  }
});
