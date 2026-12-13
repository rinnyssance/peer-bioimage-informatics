import test from "node:test";
import assert from "node:assert/strict";
import { compareMasks, readScientificSession } from "./validation.js";

test("scores maximum-cardinality matching and reports pixel overlap separately", () => {
  const prediction = Uint32Array.of(1, 1, 1, 1, 2, 2, 0, 3);
  const reference = Uint32Array.of(1, 1, 1, 2, 1, 1, 3, 0);
  const results = compareMasks(prediction, reference, 0.2);
  assert.equal(results.tp, 2);
  assert.equal(results.fp, 1);
  assert.equal(results.fn, 1);
  assert.deepEqual(results.matches.map((m) => [m.prediction_id, m.reference_id]), [[1, 2], [2, 1]]);
  assert.equal(results.precision, 2 / 3);
  assert.equal(results.pixel_iou, 6 / 8);
  assert.equal(results.pixel_dice, 12 / 14);
});
test("empty references distinguish an unavailable denominator from a miss", () => {
  const empty = Uint32Array.of(0, 0), predicted = Uint32Array.of(1, 0);
  const result = compareMasks(predicted, empty);
  assert.equal(result.fp, 1);
  assert.equal(result.recall, null);
  assert.equal(result.relative_count_error, null);
  assert.equal(compareMasks(empty, empty).pixel_iou, null);
  assert.throws(() => compareMasks(empty, empty, 0), /threshold/);
});
test("scientific sessions must match the active acquisition and engine", () => {
  const image = { id: "test", encoded_sha256: "file", raster: { width: 2, height: 3, sha256: "image" } };
  const session = { schema: "peer-scientific-session", version: 1, image, report: { engine: "engine" },
    edits: [], annotation: { edits: [], complete: true },
    label_checksums: { automatic: "a".repeat(64), corrected: "a".repeat(64) },
    notebook: { "Research question": "Test" } };
  assert.equal(readScientificSession(JSON.stringify(session), image, "engine").notebook["Research question"], "Test");
  assert.throws(() => readScientificSession(JSON.stringify(session), { ...image, encoded_sha256: "changed" }, "engine"), /matching/);
  assert.throws(() => readScientificSession(JSON.stringify(session), image, "different"), /engine/);
});
