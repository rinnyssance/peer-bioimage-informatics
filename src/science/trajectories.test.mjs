import assert from "node:assert/strict";
import test from "node:test";
import { analyzeTrajectories, compareTrackingReference, meanSquareDisplacement, simulatedTrajectory } from "./trajectories.js";

const point = (id, sample, x, y, time = sample, uncertain = false) => ({
  object_id: id, sample, sample_time_s: time, x_px: x, y_px: y, uncertain,
  identity_status: sample === 0 ? "new" : "matched",
});

test("constant velocity yields exact speed, quadratic MSD and persistence", () => {
  const result = analyzeTrajectories(simulatedTrajectory("linear"));
  const track = result.segments[0];
  assert.equal(track.duration_s, 79);
  assert.equal(track.distance, 158);
  assert.equal(track.net_displacement, 158);
  assert.equal(track.average_speed, 2);
  assert.equal(track.persistence, 1);
  assert.deepEqual(result.msd.slice(0, 2), [
    { bin: 1, pairs: 79, lag_s: 1, msd: 4 },
    { bin: 2, pairs: 78, lag_s: 2, msd: 16 },
  ]);
  assert.ok(Math.abs(result.log_log.slope - 2) < 1e-12);
});

test("stationary MSD is zero and simulated Brownian trajectories are reproducible", () => {
  const result = analyzeTrajectories(simulatedTrajectory("stationary"));
  assert.equal(result.segments[0].average_speed, 0);
  assert.equal(result.segments[0].persistence, null);
  assert.equal(result.log_log, null);
  assert.equal(result.msd[0].msd, 0);
  assert.deepEqual(simulatedTrajectory("brownian", 12), simulatedTrajectory("brownian", 12));
  assert.notDeepEqual(simulatedTrajectory("brownian", 12), simulatedTrajectory("brownian", 13));
});

test("gaps, competing assignments and untimed rows cannot bridge motion or MSD", () => {
  const data = [point(1, 0, 0, 0), point(1, 1, 1, 0, 1.2), point(1, 2, 10, 0, 2, true),
    point(1, 4, 10, 0, 4.3), point(1, 5, 10, 2, 5.4), point(1, 6, 10, 4, 5.4)];
  const result = analyzeTrajectories(data, { lagWidth: 1 });
  assert.equal(result.segments.length, 2);
  assert.equal(result.msd[0].pairs, 2);
  assert.equal(result.msd[0].msd, 2.5);
  assert.equal(result.msd[0].lag_s, (1.2 + (5.4 - 4.3)) / 2);
  assert.throws(() => meanSquareDisplacement(result.segments, 0), /lag width/);
});

test("fiducial subtraction and anisotropic spacing apply before movement metrics", () => {
  const data = [point(1, 0, 1, 1), point(1, 1, 2, 2), point(1, 2, 3, 3),
    point(2, 0, 4, 2, 1), point(2, 1, 7, 3, 3), point(2, 2, 8, 5, 4)];
  const result = analyzeTrajectories(data, { fiducial: 1, calibration: { x_um_per_px: 0.5, y_um_per_px: 2 } });
  const [first, second] = result.segments[0].steps;
  assert.equal(result.units, "µm");
  assert.equal(result.segments.length, 1);
  assert.equal(first.speed, 0.5);
  assert.equal(second.speed, 2);
  assert.equal(second.turning_angle_deg, 90);
});

test("reference comparison detects identity changes and reconnects only in the evaluation trace", () => {
  const predictions = [point(1, 0, 1, 2), point(2, 1, 2, 2), point(2, 3, 2, 2)];
  const reference = [0, 1, 2, 3, 4].map((sample) => ({ sample, object_id: "annotated", x_px: 1, y_px: 2 }));
  const result = compareTrackingReference(predictions, reference, 2);
  assert.equal(result.tp, 3);
  assert.equal(result.fn, 2);
  assert.equal(result.identity_switches, 1);
  assert.equal(result.fragmentations, 1);
  assert.equal(result.unmatched_at_end, 1);
  assert.equal(result.position_rmse_px, Math.sqrt(2 / 3));
});
