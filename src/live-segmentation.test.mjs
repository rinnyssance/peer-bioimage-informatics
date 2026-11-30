import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SPECIMEN_PRESETS,
  decodeMask,
  frameDifference,
  overlayIsCurrent,
  InstanceAssociator,
  instanceCSV,
  fittedPoint,
} from "./live-segmentation.js";
test("six presets are starting settings and plant chambers use bright foreground with border exclusion", () => {
  assert.equal(Object.keys(SPECIMEN_PRESETS).length, 6);
  assert.equal(SPECIMEN_PRESETS.plant.parameters.threshold, 100 / 255);
  assert.equal(SPECIMEN_PRESETS.plant.parameters.exclude_border, true);
});
test("mask lengths and identifiers are validated", () => {
  assert.deepEqual(
    [
      ...decodeMask({
        width: 2,
        height: 2,
        labels_rle: [
          [0, 2],
          [1, 2],
        ],
      }),
    ],
    [0, 0, 1, 1],
  );
  for (const labels_rle of [[[1, 5]], [[1, 3]], [[4000, 4]], [[-1, 4]]])
    assert.throws(() => decodeMask({ width: 2, height: 2, labels_rle }));
});
test("age and movement independently reject overlays", () => {
  const a = new Float32Array([0, 100, 0, 100]),
    b = new Float32Array([100, 0, 100, 0]);
  assert.equal(frameDifference(a, a), 0);
  assert.equal(
    overlayIsCurrent({ started: 0, fingerprint: a }, 100, a, 200, 0.3),
    true,
  );
  assert.equal(
    overlayIsCurrent({ started: 0, fingerprint: a }, 300, a, 200, 0.3),
    false,
  );
  assert.equal(
    overlayIsCurrent({ started: 0, fingerprint: a }, 100, b, 200, 0.3),
    false,
  );
});
const cell = (id, x) => ({
  id,
  x_px: x,
  y_px: 10,
  area_px2: 20,
  perimeter_px: 12,
  circularity: 0.7,
  aspect_ratio: 2,
});
const context = (time, calibration = null) => ({
  sx: 1,
  sy: 1,
  time,
  calibration,
});
test("persistent IDs are distinct from changing per-frame mask IDs; units require calibration", () => {
  const t = new InstanceAssociator();
  const a = t.update([cell(10, 10)], context(1));
  const b = t.update([cell(3, 12)], context(2, { um_per_px: 0.5 }));
  assert.equal(a[0].object_id, b[0].object_id);
  assert.equal(b[0].mask_id, 3);
  assert.equal(b[0].estimated_velocity_px_s, 2);
  assert.equal(b[0].estimated_velocity_um_s, 1);
  assert.equal(a[0].estimated_velocity_um_s, null);
  t.breakContinuity();
  const c = t.update([cell(1, 12)], context(3));
  assert.notEqual(c[0].object_id, b[0].object_id);
  assert.equal(c[0].displacement_px, null);
});
test("competing associations and invalid timing suppress velocity", () => {
  const t = new InstanceAssociator();
  t.update([cell(1, 10)], context(1));
  const rows = t.update([cell(1, 11), cell(2, 12)], context(2));
  assert.ok(rows.some((r) => r.uncertain));
  assert.ok(rows.every((r) => r.estimated_velocity_px_s == null));
  const t2 = new InstanceAssociator();
  t2.update([cell(1, 10)], context(1));
  assert.equal(
    t2.update([cell(1, 11)], context(1))[0].estimated_velocity_px_s,
    null,
  );
});
test("CSV preserves fields and quotes provenance", () => {
  const csv = instanceCSV([
    { object_id: 1, warning: 'possible "merge"', parameters_json: '{"a":1}' },
  ]);
  assert.match(csv, /perimeter_px/);
  assert.match(csv, /estimated_velocity_um_s/);
  assert.match(csv, /possible ""merge""/);
});

// Selection must use the contained image, not the canvas CSS box.
test("region selection handles pillarbox and letterbox space", () => {
  const rect = { left: 10, top: 20, width: 1000, height: 400 };
  assert.deepEqual(fittedPoint(rect, 640, 480, 510, 220), { x: 320, y: 240 });
  assert.equal(fittedPoint(rect, 640, 480, 20, 220), null);
  assert.equal(fittedPoint(rect, 640, 480, 999, 220), null);
  assert.deepEqual(
    fittedPoint(
      { left: 0, top: 0, width: 400, height: 800 },
      640,
      480,
      200,
      400,
    ),
    { x: 320, y: 240 },
  );
  assert.equal(
    fittedPoint(
      { left: 0, top: 0, width: 400, height: 800 },
      640,
      480,
      200,
      10,
    ),
    null,
  );
});
test("dense segmentation candidates are retained beyond the motion tracker's default cap", () => {
  const t = new InstanceAssociator();
  const rows = t.update(
    Array.from({ length: 650 }, (_, i) => cell(i + 1, i * 40)),
    context(1),
  );
  assert.equal(rows.length, 650);
  assert.equal(new Set(rows.map((r) => r.object_id)).size, 650);
});

test("rounded processing dimensions map into the original image display rectangle", () => {
  const rect = { left: 10, top: 20, width: 1000, height: 600 };
  assert.equal(fittedPoint(rect, 319, 239, 109.9, 60, 640, 480), null);
  assert.deepEqual(fittedPoint(rect, 319, 239, 110, 20, 640, 480), {
    x: 0,
    y: 0,
  });
  assert.deepEqual(fittedPoint(rect, 319, 239, 909.9, 619.9, 640, 480), {
    x: 318,
    y: 238,
  });
});
