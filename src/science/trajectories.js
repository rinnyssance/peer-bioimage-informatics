export const TRAJECTORY_METHOD = "peer-trajectories-1";
const finite = Number.isFinite;

function normalize(row) {
  return {
    id: row.object_id, frame: row.sample, time: row.sample_time_s ?? row.media_time_s,
    x: row.x_px, y: row.y_px, uncertain: row.uncertain === true,
    status: row.identity_status ?? row.status, area: row.area_px2 ?? row.contour_area_px2,
    circularity: row.circularity, aspect: row.aspect_ratio,
  };
}

function good(row) {
  return !row.uncertain && ["new", "matched"].includes(row.status) &&
    Number.isInteger(row.frame) && finite(row.time) && finite(row.x) && finite(row.y);
}

function quantileMedian(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length ? (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2 : null;
}

function motionSegment(points, id, part, areaScale) {
  const steps = [];
  let previousHeading = null, distance = 0;
  for (let i = 1; i < points.length; i++) {
    const previous = points[i - 1], current = points[i];
    const dx = current.x - previous.x, dy = current.y - previous.y;
    const dt = current.time - previous.time, length = Math.hypot(dx, dy);
    const heading = length ? (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360 : null;
    const turn = heading != null && previousHeading != null ? (heading - previousHeading + 540) % 360 - 180 : null;
    distance += length;
    steps.push({
      object_id: id, segment: part, sample: current.frame, time_s: current.time, dt_s: dt,
      x: current.x, y: current.y, dx, dy, distance: length, speed: length / dt,
      direction_deg: heading, turning_angle_deg: turn,
      area_change: finite(previous.area) && finite(current.area) ? (current.area - previous.area) * areaScale : null,
      circularity_change: finite(previous.circularity) && finite(current.circularity) ? current.circularity - previous.circularity : null,
      aspect_ratio_change: finite(previous.aspect) && finite(current.aspect) ? current.aspect - previous.aspect : null,
    });
    previousHeading = heading;
  }
  const start = points[0], last = points.at(-1), duration = last.time - start.time;
  const dx = last.x - start.x, dy = last.y - start.y, net = Math.hypot(dx, dy);
  return {
    id: id + "." + part, object_id: id, segment: part, points, steps,
    observations: points.length, first_sample: start.frame, last_sample: last.frame,
    duration_s: duration, distance, net_displacement: net,
    average_speed: duration > 0 ? distance / duration : null,
    direction_deg: net ? (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360 : null,
    persistence: distance ? net / distance : null,
  };
}

export function meanSquareDisplacement(segments, binWidth, maxBins = 24) {
  if (!finite(binWidth) || binWidth <= 0 || !Number.isInteger(maxBins) || maxBins < 1 || maxBins > 64)
    throw new Error("Choose a positive lag width and up to 64 lag bins.");
  const bins = Array.from({ length: maxBins + 1 }, () => ({ n: 0, tau: 0, d2: 0 }));
  for (const { points } of segments) {
    for (let a = 0; a < points.length; a++) {
      for (let b = a + 1; b < points.length; b++) {
        const lag = points[b].time - points[a].time;
        const bin = Math.round(lag / binWidth);
        if (bin > maxBins) break;
        if (!bin) continue;
        const target = bins[bin];
        target.n++;
        target.tau += lag;
        target.d2 += (points[b].x - points[a].x) ** 2 + (points[b].y - points[a].y) ** 2;
      }
    }
  }
  return bins.flatMap(({ n, tau, d2 }, bin) => n ?
    [{ bin, pairs: n, lag_s: tau / n, msd: d2 / n }] : []);
}

export function logLogSlope(msd) {
  const points = msd.filter((row) => row.pairs >= 3 && row.lag_s > 0 && row.msd > 0);
  if (points.length < 3) return null;
  const n = points.length;
  const data = points.map((row) => [Math.log(row.lag_s), Math.log(row.msd)]);
  const mx = data.reduce((s, [x]) => s + x, 0) / n;
  const my = data.reduce((s, [, y]) => s + y, 0) / n;
  const variance = data.reduce((s, [x]) => s + (x - mx) ** 2, 0);
  if (!variance) return null;
  return { slope: data.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / variance, bins: n };
}

export function analyzeTrajectories(rawRows, { calibration, fiducial, minPoints = 2, lagWidth, maxBins = 24 } = {}) {
  if (!Number.isInteger(minPoints) || minPoints < 2 || minPoints > 120)
    throw new Error("Choose a minimum of 2 to 120 track observations.");
  if (rawRows.length > 80000) throw new Error("Trajectory analysis accepts up to 80,000 observations.");
  const rows = rawRows.map(normalize);
  const sx = calibration?.x_um_per_px ?? calibration?.um_per_px;
  const sy = calibration?.y_um_per_px ?? calibration?.um_per_px;
  if (calibration && (!(sx > 0) || !(sy > 0) || !finite(sx) || !finite(sy)))
    throw new Error("The recorded calibration has invalid axis spacing.");
  const units = calibration ? "µm" : "px";
  const reference = fiducial == null ? [] : rows.filter((row) => row.id === fiducial && good(row))
    .sort((a, b) => a.frame - b.frame);
  if (fiducial != null && reference.length < 2) throw new Error("The fiducial needs at least two unambiguous observations.");
  const drift = new Map(reference.map((row) => [row.frame, [
    row.x - reference[0].x, row.y - reference[0].y,
  ]]));
  const tracks = new Map();
  const segments = [];
  let rejected = 0;
  for (const row of rows) {
    if (row.id === fiducial) continue;
    if (!tracks.has(row.id)) tracks.set(row.id, []);
    tracks.get(row.id).push(row);
  }
  for (const [id, observations] of tracks) {
    observations.sort((a, b) => a.frame - b.frame);
    let points = [], part = 0;
    const flush = () => {
      if (points.length) part++;
      if (points.length >= minPoints) segments.push(motionSegment(points, id, part, (sx ?? 1) * (sy ?? 1)));
      points = [];
    };
    for (const row of observations) {
      const correction = fiducial == null ? [0, 0] : drift.get(row.frame);
      if (!good(row) || !correction) {
        rejected++;
        flush();
        continue;
      }
      const last = points.at(-1);
      if (last && (row.frame !== last.frame + 1 || row.time <= last.time || row.status === "new")) flush();
      points.push({ frame: row.frame, time: row.time, x: (row.x - correction[0]) * (sx ?? 1),
        y: (row.y - correction[1]) * (sy ?? 1), area: row.area, circularity: row.circularity, aspect: row.aspect });
    }
    flush();
  }
  const binWidth = lagWidth ?? quantileMedian(segments.flatMap(({ steps }) => steps.map((step) => step.dt_s)));
  const msd = binWidth == null ? [] : meanSquareDisplacement(segments, binWidth, maxBins);
  return { method: TRAJECTORY_METHOD, units, bin_width_s: binWidth, min_points: minPoints,
    max_lag_bins: maxBins, fiducial_id: fiducial ?? null, rejected_rows: rejected, segments, msd, log_log: logLogSlope(msd) };
}

export function simulatedTrajectory(kind, seed = 721) {
  if (!["linear", "stationary", "brownian"].includes(kind)) throw new Error("Unknown synthetic trajectory.");
  let state = seed >>> 0, x = 20, y = 20;
  const uniform = () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) + 0.5) / 4294967296;
  return Array.from({ length: 80 }, (_, i) => {
    if (kind === "linear") x = 20 + 2 * i;
    if (kind === "brownian" && i) {
      const radius = Math.sqrt(-2 * Math.log(uniform())) * Math.sqrt(2);
      const angle = 2 * Math.PI * uniform();
      x += radius * Math.cos(angle);
      y += radius * Math.sin(angle);
    }
    return { object_id: 1, sample: i, sample_time_s: i, x_px: x, y_px: y, uncertain: false,
      identity_status: i ? "matched" : "new", area_px2: 10 };
  });
}

export function compareTrackingReference(rawRows, reference, tolerance = 5) {
  if (!finite(tolerance) || tolerance <= 0) throw new Error("Choose a positive position tolerance in pixels.");
  if (!Array.isArray(reference) || !reference.length || reference.length > 20000)
    throw new Error("Supply between 1 and 20,000 independently annotated reference points.");
  const refByFrame = new Map(), observed = new Map(), used = new Set(), trace = new Map();
  for (const row of reference) {
    const { sample, object_id: id, x_px: x, y_px: y } = row ?? {};
    if (!Number.isInteger(sample) || sample < 0 || typeof id !== "string" || !id.trim() ||
      ![x, y].every(finite)) throw new Error("Reference points need a sample, object ID and finite x/y pixels.");
    const key = JSON.stringify([sample, id]);
    if (used.has(key)) throw new Error("Reference object IDs must be unique within each sample.");
    used.add(key);
    if (!refByFrame.has(sample)) refByFrame.set(sample, []);
    const frame = refByFrame.get(sample);
    if (frame.length >= 2000) throw new Error("Reference comparison supports up to 2,000 points per sample.");
    frame.push({ id, x, y });
    if (!trace.has(id)) trace.set(id, []);
  }
  for (const row of rawRows.map(normalize)) {
    if (!good(row) || !refByFrame.has(row.frame)) continue;
    if (!observed.has(row.frame)) observed.set(row.frame, []);
    observed.get(row.frame).push(row);
  }
  let tp = 0, fp = 0, fn = 0, squared = 0;
  for (const [sample, truth] of [...refByFrame].sort((a, b) => a[0] - b[0])) {
    const predictions = (observed.get(sample) ?? []).sort((a, b) => a.id - b.id);
    const edges = truth.map((point) => predictions.map((p, i) =>
      ({ i, error: Math.hypot(point.x - p.x, point.y - p.y) })).filter((edge) => edge.error <= tolerance)
      .sort((a, b) => a.error - b.error || a.i - b.i));
    const owners = new Map();
    const assign = (r, visited) => {
      for (const edge of edges[r]) {
        if (visited.has(edge.i)) continue;
        visited.add(edge.i);
        const previous = owners.get(edge.i);
        if (!previous || assign(previous.r, visited)) {
          owners.set(edge.i, { r, error: edge.error });
          return true;
        }
      }
      return false;
    };
    for (let r = 0; r < truth.length; r++) assign(r, new Set());
    const matched = new Map();
    for (const [i, assignment] of owners) {
      matched.set(assignment.r, predictions[i].id);
      squared += assignment.error ** 2;
    }
    truth.forEach((point, r) => trace.get(point.id).push(matched.get(r) ?? null));
    tp += matched.size;
    fp += predictions.length - matched.size;
    fn += truth.length - matched.size;
  }
  let fragmentations = 0, identitySwitches = 0, neverMatched = 0, unmatchedAtEnd = 0;
  for (const history of trace.values()) {
    let previous = null, seen = false;
    for (const id of history) {
      if (id != null) {
        if (previous == null && seen) fragmentations++;
        if (previous != null && id !== previous) identitySwitches++;
        seen = true;
      }
      previous = id;
    }
    if (!seen) neverMatched++;
    else if (previous == null) unmatchedAtEnd++;
  }
  return { tp, fp, fn, identity_switches: identitySwitches, fragmentations,
    never_matched_tracks: neverMatched, unmatched_at_end: unmatchedAtEnd,
    position_rmse_px: tp ? Math.sqrt(squared / tp) : null, tolerance_px: tolerance };
}
