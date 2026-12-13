import test from "node:test";
import assert from "node:assert/strict";
import { preparedSpecimens } from "../prepared-specimens.js";
import { specimenProfile } from "./specimen-profiles.js";
import { groupCandidates } from "./grouping.js";
import { evidencePackage, mergeEvidence, validateEvidence } from "./feature-evidence.js";

const specimenImage = (specimen) => ({ id: specimen.id, encoded_sha256: specimen.sha256 });

test("each hash-pinned prepared field offers explicit options; unknown images use the general workflow", () => {
  assert.equal(preparedSpecimens.length, 10);
  for (const specimen of preparedSpecimens) {
    const profile = specimenProfile(specimenImage(specimen));
    assert.equal(profile.id, specimen.id);
    assert.equal(profile.specimen.modality, specimen.modality);
    assert.equal(profile.version, 1);
    assert.ok(profile.target && profile.review);
    assert.equal(specimenProfile({ ...specimenImage(specimen), encoded_sha256: "other" }), null);
  }
  assert.equal(specimenProfile({ id: "unknown" }), null);
  const pollen = preparedSpecimens.find((specimen) => specimen.id === "prepared-pollen");
  assert.equal(specimenProfile(specimenImage(pollen)).settings.polarity, "bright");
});

test("grouping is deterministic and leaves unavailable, uncertain and excluded rows separate", () => {
  const rows = [
    { id: 9, area_px2: 94, circularity: 0.3 },
    { id: 1, area_px2: 9, circularity: 0.91 },
    { id: 2, area_px2: 11, circularity: 0.86 },
    { id: 7, area_px2: 89, circularity: 0.35 },
    { id: 3, area_px2: 10, circularity: null },
    { id: 4, area_px2: 50, circularity: 0.1, uncertain: true },
    { id: 5, area_px2: 51, circularity: 0.1, excluded: true },
  ];
  const features = ["area_px2", "circularity"];
  const groups = groupCandidates(rows, features, 2);
  assert.deepEqual(groupCandidates(rows.toReversed(), features, 2), groups);
  assert.deepEqual(groups.assignments.map(({ object_id, group }) => [object_id, group]), [[1, 1], [2, 1], [7, 2], [9, 2]]);
  assert.equal(groups.omitted, 3);
  assert.equal(groups.groups[0].centroid.area_px2, 10);
  assert.equal(groups.converged, true);
  assert.throws(() => groupCandidates(rows.map((row) => ({ ...row, circularity: 1 })), features, 2), /measurements that vary/);
  assert.throws(() => groupCandidates(rows, features, 5), /Too few/);
});

test("feature evidence keeps researcher-entered labels separate by scope and preserves unknown", () => {
  const record = {
    id: "101", target_id: "1", run_id: "run", feature_method: "peer-object-measurements-1",
    task: "structure", scope: "object", status: "unknown", label: "should not appear",
    reviewer: "Analyst", specimen_group: "Acquisition 1", evidence: "Independent review, boundary unclear",
    created_at: "2026-12-13T12:00:00Z", features: { area_px2: 22 },
    source: { kind: "still", acquisition_id: "field-a", raster_sha256: "a".repeat(64) },
  };
  const verified = validateEvidence(record);
  assert.equal(verified.label, null);
  assert.deepEqual(mergeEvidence([verified], evidencePackage([verified])), [verified]);
  assert.throws(() => mergeEvidence([verified], evidencePackage([{ ...verified, reviewer: "Another" }])), /conflicting/);
  assert.throws(() => validateEvidence({ ...record, task: "specimen" }), /scope/);
  assert.throws(() => validateEvidence({ ...record, features: { area_px2: Infinity } }), /unsupported/);
  assert.throws(() => validateEvidence({ ...record, specimen_group: "" }), /required/);
  assert.equal(validateEvidence({ ...record, status: "recorded", label: "Checked region" }).label, "Checked region");
});
