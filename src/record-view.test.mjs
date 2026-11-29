import test from "node:test";
import assert from "node:assert/strict";
import {
  observationView,
  publishedView,
  linesForPairs,
  calibrationReference,
} from "./record-view.js";
const rows = [
  {
    measurement_id: "a",
    sample_id: "S1",
    image_id: "i",
    cell_id: "N10",
    measurement_type: "LENGTH",
    distance_px: 10,
    distance_um: null,
    observed_at: "2026-11-28T10:00:00Z",
    observer: "Erin",
    notes: "Diffuse boundary",
    origin: "USER_OBSERVATION",
  },
  {
    measurement_id: "b",
    sample_id: "S1",
    image_id: "i",
    cell_id: "N2",
    measurement_type: "WIDTH",
    distance_px: 4,
    distance_um: 2,
    observed_at: "2026-11-28T11:00:00Z",
    observer: "Other",
    origin: "IMPORTED_UNVERIFIED",
    calibration_reference: JSON.stringify({ source: "Stage reference A" }),
  },
  {
    measurement_id: "c",
    sample_id: "S2",
    image_id: "j",
    cell_id: "N2",
    measurement_type: "LENGTH",
    distance_px: 8,
    distance_um: 4,
    observed_at: "2026-11-28T09:00:00Z",
    observer: "AI",
    origin: "AI_PREPARED_EXAMPLE",
  },
];
test("record query finds notes, calibration source and explicit provenance", () => {
  assert.deepEqual(
    observationView(rows, { query: " DIFFUSE " }).map((r) => r.measurement_id),
    ["a"],
  );
  assert.deepEqual(
    observationView(rows, { query: "stage reference" }).map(
      (r) => r.measurement_id,
    ),
    ["b"],
  );
  assert.deepEqual(
    observationView(rows, { query: "AI-prepared" }).map(
      (r) => r.measurement_id,
    ),
    ["c"],
  );
});
test("origin and measurement filters combine without changing source records", () => {
  const original = JSON.stringify(rows);
  assert.deepEqual(
    observationView(rows, { origin: "USER_OBSERVATION", type: "WIDTH" }),
    [],
  );
  assert.deepEqual(
    observationView(rows, {
      type: "LENGTH",
      sortBy: "distance_px",
      direction: "asc",
    }).map((r) => r.measurement_id),
    ["c", "a"],
  );
  assert.equal(JSON.stringify(rows), original);
});
test("numeric physical sort leaves unknown distances last in both directions", () => {
  assert.deepEqual(
    observationView(rows, { sortBy: "distance_um", direction: "asc" }).map(
      (r) => r.measurement_id,
    ),
    ["b", "c", "a"],
  );
  assert.deepEqual(
    observationView(rows, { sortBy: "distance_um", direction: "desc" }).map(
      (r) => r.measurement_id,
    ),
    ["c", "b", "a"],
  );
});
test("natural object sort is stable for repeated keys and uses original row identities", () => {
  const result = observationView(rows, { sortBy: "cell_id", direction: "asc" });
  assert.deepEqual(
    result.map((r) => r.measurement_id),
    ["b", "c", "a"],
  );
  assert.equal(result[0], rows[1]);
  assert.throws(() => observationView(rows, { sortBy: "unsupported" }));
});
test("paired table scope maps to exact constituent line IDs without cross-image leakage", () => {
  assert.deepEqual(
    linesForPairs(rows, [
      { sample_id: "S1", image_id: "i", cell_id: "N2" },
    ]).map((r) => r.measurement_id),
    ["b"],
  );
  assert.deepEqual(linesForPairs(rows, []), []);
});
test("published scope matches plate/well identifiers and keeps raw row identity", () => {
  const profiles = [
    { Image_Metadata_Plate: "P1", Image_Metadata_Well: "B03" },
    { Image_Metadata_Plate: "P2", Image_Metadata_Well: "C04" },
  ];
  assert.deepEqual(publishedView(profiles, " b03 "), [profiles[0]]);
  assert.deepEqual(publishedView(profiles, "none"), []);
  assert.equal(calibrationReference(rows[1]).source, "Stage reference A");
  assert.equal(calibrationReference(rows[0]), null);
});
