// Peer-authored experimental association/export logic; no biological classifier.
export const DEFAULT_TRACKING = Object.freeze({
  contrast: 1,
  brightness: 0,
  threshold: 100,
  darkObjects: true,
  minArea: 50,
  maxArea: 50000,
  maxDistance: 50,
  maxMissed: 3,
  interval: 0.5,
  processingWidth: 640,
  thresholdMode: "fixed",
  channel: "gray",
  openRadius: 0,
  closeRadius: 0,
  excludeBorder: true,
});
export function trackingParameters(values) {
  const p = {
    thresholdMode: "fixed",
    channel: "gray",
    openRadius: 0,
    closeRadius: 0,
    excludeBorder: true,
    ...values,
  };
  if (
    !["fixed", "otsu", "adaptive"].includes(p.thresholdMode) ||
    !["gray", "red", "green", "blue"].includes(p.channel)
  )
    throw new Error("Invalid threshold mode or channel.");
  for (const k of ["openRadius", "closeRadius"])
    if (!Number.isInteger(Number(p[k])) || Number(p[k]) < 0 || Number(p[k]) > 5)
      throw new Error("Morphology radius must be 0–5.");
  p.openRadius = Number(p.openRadius);
  p.closeRadius = Number(p.closeRadius);
  const bounds = {
    contrast: [0.1, 4],
    brightness: [-255, 255],
    threshold: [0, 255],
    minArea: [1, 40000000],
    maxArea: [1, 40000000],
    maxDistance: [1, 10000],
    maxMissed: [0, 30],
    interval: [0.1, 10],
    processingWidth: [160, 1024],
  };
  for (const [key, [min, max]] of Object.entries(bounds)) {
    p[key] = Number(p[key]);
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max)
      throw new Error(`Invalid ${key}: expected ${min}–${max}.`);
  }
  for (const key of ["maxMissed", "processingWidth"])
    if (!Number.isInteger(p[key]))
      throw new Error(`${key} must be an integer.`);
  if (p.minArea > p.maxArea)
    throw new Error("Minimum area must not exceed maximum area.");
  p.darkObjects = Boolean(p.darkObjects);
  return p;
}
export function trackingCalibration(scale, reference) {
  if (scale === "") return null;
  const value = Number(scale);
  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 1000000 ||
    !reference.trim()
  )
    throw new Error(
      "Calibration needs a positive µm/pixel value and a reference for this video setup.",
    );
  return {
    um_per_px: value,
    reference: reference.trim(),
    assigned_at: new Date().toISOString(),
    basis: "User supplied, original decoded video pixels; isotropic assumption",
  };
}
export class CentroidTracker {
  constructor(parameters, { maxObjects = 100 } = {}) {
    if (!Number.isInteger(maxObjects) || maxObjects < 1 || maxObjects > 2000)
      throw new Error("Invalid object capacity");
    this.maxObjects = maxObjects;
    this.parameters = trackingParameters(parameters);
    this.tracks = new Map();
    this.nextId = 1;
  }
  update(detections) {
    if (detections.length > this.maxObjects)
      throw new Error(
        "More than 100 candidate objects. Increase minimum area or adjust threshold.",
      );
    for (const d of detections)
      if (![d.x, d.y, d.area].every(Number.isFinite))
        throw new Error("Invalid detection coordinates.");
    const candidates = [];
    const tc = new Map(),
      dc = new Map();
    for (const t of this.tracks.values())
      for (let i = 0; i < detections.length; i++) {
        const distance = Math.hypot(
          t.x - detections[i].x,
          t.y - detections[i].y,
        );
        if (distance <= this.parameters.maxDistance) {
          candidates.push({ t, i, distance });
          tc.set(t.id, (tc.get(t.id) || 0) + 1);
          dc.set(i, (dc.get(i) || 0) + 1);
        }
      }
    candidates.sort(
      (a, b) => a.distance - b.distance || a.t.id - b.t.id || a.i - b.i,
    );
    const usedT = new Set(),
      usedD = new Set(),
      rows = [];
    for (const c of candidates) {
      if (usedT.has(c.t.id) || usedD.has(c.i)) continue;
      const d = detections[c.i],
        ambiguous = tc.get(c.t.id) > 1 || dc.get(c.i) > 1;
      rows.push({
        ...d,
        id: c.t.id,
        status: c.t.missed ? "reacquired" : "matched",
        uncertain: ambiguous || c.t.missed > 0,
        warning: ambiguous
          ? "Competing associations; possible identity change"
          : c.t.missed
            ? "Reacquired after a gap; possible identity change"
            : "",
        distance_px: c.distance,
      });
      Object.assign(c.t, d, { missed: 0 });
      usedT.add(c.t.id);
      usedD.add(c.i);
    }
    for (const t of this.tracks.values())
      if (!usedT.has(t.id)) {
        t.missed++;
        const lost = t.missed > this.parameters.maxMissed;
        rows.push({
          id: t.id,
          x: null,
          y: null,
          area: null,
          status: lost ? "lost" : "missing",
          uncertain: true,
          warning:
            "No assigned detection; occlusion, merge or departure possible",
          distance_px: null,
        });
        if (lost) this.tracks.delete(t.id);
      }
    detections.forEach((d, i) => {
      if (!usedD.has(i)) {
        const id = this.nextId++;
        this.tracks.set(id, { ...d, id, missed: 0 });
        rows.push({
          ...d,
          id,
          status: "new",
          uncertain: Boolean(dc.get(i)),
          warning: dc.get(i)
            ? "Unassigned competing detection; possible split or identity change"
            : "New tentative object; identity unvalidated",
          distance_px: null,
        });
      }
    });
    return rows;
  }
  breakContinuity(
    reason = "Processing paused; identity continuity was broken",
  ) {
    const rows = [...this.tracks.values()].map((t) => ({
      id: t.id,
      x: null,
      y: null,
      area: null,
      status: "lost",
      uncertain: true,
      warning: reason,
      distance_px: null,
    }));
    this.tracks.clear();
    return rows;
  }
}
export function trackingCSV(rows) {
  const fields = [
    "run_id",
    "sample",
    "object_id",
    "status",
    "uncertain",
    "warning",
    "observed_at",
    "media_time_s",
    "timing_basis",
    "source",
    "x_px",
    "y_px",
    "contour_area_px2",
    "step_distance_px",
    "x_um",
    "y_um",
    "contour_area_um2",
    "um_per_px",
    "calibration_reference",
    "parameters_json",
  ];
  const cell = (v) => '"' + String(v ?? "").replaceAll('"', '""') + '"';
  return (
    [
      fields.join(","),
      ...rows.map((r) => fields.map((k) => cell(r[k])).join(",")),
    ].join("\r\n") + "\r\n"
  );
}
export function observationRows(objects, context) {
  const c = context.calibration,
    s = c?.um_per_px;
  return objects.map((o) => ({
    ...context,
    object_id: o.id,
    status: o.status,
    uncertain: o.uncertain,
    warning: o.warning,
    x_px: o.x,
    y_px: o.y,
    contour_area_px2: o.area,
    step_distance_px: o.distance_px,
    x_um: o.x === null || !s ? null : o.x * s,
    y_um: o.y === null || !s ? null : o.y * s,
    contour_area_um2: o.area === null || !s ? null : o.area * s * s,
    um_per_px: s ?? null,
    calibration_reference: c?.reference ?? "",
    parameters_json: JSON.stringify(context.parameters),
  }));
}
