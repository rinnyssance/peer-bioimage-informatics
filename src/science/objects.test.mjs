import { test } from "node:test";
import assert from "node:assert/strict";
import { measureObjects } from "./objects.js";
import { applyObjectEdit, encodeLabels, replayEdits } from "./object-edits.js";
import { distribution, reviewStatistics } from "./object-statistics.js";
import { axisCalibration } from "./calibration.js";

function raster(width, height, sample, Type = Uint32Array) {
  return Type.from({ length: width * height }, (_, i) => sample(i % width, Math.floor(i / width)));
}

test("candidate features preserve native pixel geometry, intensity and anisotropic units", () => {
  const width = 10, height = 7;
  const labels = raster(width, height, (x, y) =>
    x >= 1 && x <= 3 && y >= 2 && y <= 3 ? 1 : x === 8 && y === 2 ? 2 : 0);
  const original = raster(width, height, (x, y) => labels[y * width + x] === 1 ? 10 * x + 10 * y : 5, Uint8Array);
  const calibration = axisCalibration({
    x: 0.5, y: 0.25, unit: "um", source: "synthetic", method: "manual", imageId: "synthetic", checksum: "fixture",
  });
  const [first, second] = measureObjects(labels, original, { width, height }, calibration);
  assert.equal(first.area_px2, 6);
  assert.equal(first.area_um2, 0.75);
  assert.deepEqual(first.bbox, [1, 2, 4, 4]);
  assert.equal(first.centroid_x_px, 2.5);
  assert.equal(first.centroid_y_px, 3);
  assert.equal(first.perimeter_px, 10);
  assert.equal(first.perimeter_um, 4);
  assert.equal(first.feret_px, Math.sqrt(13));
  assert.equal(first.feret_um, Math.sqrt(2.5));
  assert.equal(first.hull_area_px2, 6);
  assert.equal(first.solidity, 1);
  assert.ok(first.major_axis_px > first.minor_axis_px);
  assert.equal(first.orientation_deg, 0);
  assert.equal(first.mean_dn, 45);
  assert.equal(first.median_dn, 45);
  assert.equal(first.local_background_px, 10);
  assert.equal(first.local_background_dn, 5);
  assert.equal(first.corrected_integrated_dn, 240);
  assert.equal(first.glcm_contrast_dn2, 100);
  assert.equal(first.texture_pair_count, 7);
  assert.equal(first.edge_pair_fraction, 0);
  assert.equal(second.texture_pair_count, 0);
  assert.equal(first.nearest_neighbor_px, Math.hypot(6, 0.5));
  assert.equal(first.neighbors_within_50_px, 1);
  assert.equal(first.distance_to_frame_px, 1);
  assert.equal(first.edge_truncated, false);
});

test("hull covers the union of pixel footprints, labels at frame edges and zero background", () => {
  const rows = measureObjects(Uint32Array.from([1, 1, 1, 0]), Uint8Array.from([10, 20, 30, 40]), { width: 2, height: 2 });
  assert.equal(rows[0].hull_area_px2, 3.5);
  assert.equal(rows[0].perimeter_px, 8);
  assert.equal(rows[0].local_background_px, 1);
  assert.equal(rows[0].local_background_dn, 40);
  assert.equal(rows[0].edge_truncated, true);
  const filled = measureObjects(Uint32Array.of(1), Uint8Array.of(100), { width: 1, height: 1 })[0];
  assert.equal(filled.feret_px, Math.sqrt(2));
  assert.equal(filled.local_background_dn, null);
  assert.equal(filled.nearest_neighbor_px, null);
  assert.equal(filled.aspect_ratio, null);
});

test("object geometry and review edits replay, undo and preserve automatic pixels", () => {
  const width = 9, height = 6, dimensions = { width, height };
  const automatic = raster(width, height, (x, y) => x >= 1 && x <= 4 && y >= 1 && y <= 3 ? 1 : x === 7 && y === 2 ? 2 : 0);
  const untouched = automatic.slice();
  const split = { type: "split", id: 1, points: [[3, 0], [3, 6]] };
  const merge = { type: "merge", id: 1, other: 3 };
  const exclude = { type: "exclude", id: 1 };
  const uncertain = { type: "uncertain", id: 1 };
  const draw = { type: "redraw", id: 2, points: [[6, 1], [9, 1], [9, 4], [6, 4]] };
  const remove = { type: "delete", id: 1 };
  const add = { type: "add", points: [[1, 1], [4, 1], [4, 4], [1, 4]] };
  const splitState = replayEdits(automatic, 2, [split], dimensions, 4);
  assert.equal(splitState.labels.filter((id) => id === 3).length, 6);
  assert.throws(() => applyObjectEdit(splitState, { ...add, points: [[1, 1], [8, 1], [8, 4], [1, 4]] }, dimensions, 4), /overlaps/);
  assert.throws(() => applyObjectEdit(splitState, { ...split, points: [[0, 0], [0, 4]] }, dimensions, 4), /two connected/);
  const reviewed = replayEdits(automatic, 2, [split, merge, exclude, uncertain, draw], dimensions, 4);
  assert.deepEqual(reviewed.review.get(1), { excluded: true, uncertain: true, disposition: "review" });
  assert.equal(reviewed.labels.filter((id) => id === 2).length, 9);
  const final = replayEdits(automatic, 2, [split, merge, exclude, uncertain, draw, remove, add], dimensions, 4);
  assert.equal(final.labels.includes(1), false);
  assert.equal(final.labels.filter((id) => id === 4).length, 9);
  assert.deepEqual(automatic, untouched);
  const bytes = Buffer.from(encodeLabels(final.labels), "base64");
  assert.deepEqual(Uint32Array.from(final.labels, (_, i) => bytes.readUInt32LE(i * 4)), final.labels);
  assert.notEqual(encodeLabels(automatic), encodeLabels(final.labels));
});

test("distribution uses inclusive bands and robust flags without automatically removing outliers", () => {
  const rows = [10, 11, 12, 13, 80, 99].map((area_px2, i) => ({
    id: i + 1, area_px2, circularity: i === 2 ? 0.2 : 0.9, excluded: i === 5,
  }));
  const result = reviewStatistics(rows, "area_px2");
  assert.equal(result.reference.n, 5);
  assert.equal(result.reference.median, 12);
  assert.equal(result.reference.mad, 1);
  assert.equal(result.reference.q3 - result.reference.q1, 2);
  assert.deepEqual([...result.outliers], [5]);
  assert.ok(result.included.some((row) => row.id === 5));
  const filtered = reviewStatistics(rows, "area_px2", [
    { key: "area_px2", min: 10, max: 13 }, { key: "circularity", min: 0.5, max: 1 },
  ]);
  assert.deepEqual(filtered.included.map((row) => row.id), [1, 2, 4]);
  assert.equal(filtered.distribution.bins.reduce((a, b) => a + b), 3);
  assert.equal(distribution([null, undefined, NaN]), null);
  assert.deepEqual(distribution([4, 4]).bins, [2]);
});
