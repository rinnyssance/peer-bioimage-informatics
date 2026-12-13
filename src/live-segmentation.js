import { CentroidTracker, DEFAULT_TRACKING } from "./tracking.js";
export const LIVE_ENGINE = "peer-watershed-live-2026-11-29.2";
export function fittedPoint(
  rect,
  width,
  height,
  x,
  y,
  displayWidth = width,
  displayHeight = height,
) {
  const scale = Math.min(
    rect.width / displayWidth,
    rect.height / displayHeight,
  );
  const fittedWidth = displayWidth * scale;
  const fittedHeight = displayHeight * scale;
  const px = Math.floor(
      ((x - rect.left - (rect.width - fittedWidth) / 2) / fittedWidth) * width,
    ),
    py = Math.floor(
      ((y - rect.top - (rect.height - fittedHeight) / 2) / fittedHeight) *
        height,
    );
  return px >= 0 && py >= 0 && px < width && py < height
    ? { x: px, y: py }
    : null;
}
const base = {
  preset: "interiors",
  channel: "red",
  sigma: 0.8,
  gamma: 1,
  threshold: 100 / 255,
  threshold_mode: "fixed",
  min_area: 40,
  max_area: 10000,
  seed_distance: 8,
  close_radius: 0,
  open_radius: 0,
  exclude_border: true,
  roi: null,
};
export const SPECIMEN_PRESETS = {
  plant: { label: "Stained plant tissue", parameters: { ...base } },
  isolated: {
    label: "Isolated cells",
    parameters: {
      ...base,
      preset: "bright",
      channel: "gray",
      threshold_mode: "otsu",
      seed_distance: 12,
    },
  },
  nuclei: {
    label: "Fluorescent nuclei",
    parameters: {
      ...base,
      preset: "bright",
      channel: "gray",
      threshold: 0.3,
      gamma: 0.4,
      min_area: 80,
      max_area: 30000,
      seed_distance: 12,
    },
  },
  pond: {
    label: "Pond-water microorganisms",
    parameters: {
      ...base,
      preset: "dark",
      channel: "gray",
      threshold_mode: "adaptive",
      max_area: 5000,
    },
  },
  pollen: {
    label: "Pollen grains",
    parameters: {
      ...base,
      preset: "dark",
      channel: "gray",
      threshold_mode: "otsu",
      open_radius: 1,
      seed_distance: 12,
    },
  },
  custom: { label: "Custom specimen", parameters: { ...base } },
};
export function decodeMask(result) {
  if (
    !Number.isInteger(result.width) ||
    !Number.isInteger(result.height) ||
    result.width < 1 ||
    result.height < 1 ||
    result.width * result.height > 4e6
  )
    throw Error("Invalid segmentation dimensions");
  const labels = new Uint16Array(result.width * result.height);
  let offset = 0;
  for (const [value, count] of result.labels_rle) {
    if (
      !Number.isInteger(value) ||
      value < 0 ||
      value > 2000 ||
      !Number.isInteger(count) ||
      count < 1 ||
      offset + count > labels.length
    )
      throw Error("Invalid label mask");
    labels.fill(value, offset, offset + count);
    offset += count;
  }
  if (offset !== labels.length) throw Error("Incomplete label mask");
  return labels;
}
export function frameDifference(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let sum = 0,
    sq = 0,
    diff = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i];
    sq += a[i] * a[i];
    diff += (a[i] - b[i]) ** 2;
  }
  return (
    Math.sqrt(diff / a.length) /
    Math.max(12, Math.sqrt(Math.max(0, sq / a.length - (sum / a.length) ** 2)))
  );
}
export function overlayIsCurrent(sample, now, gray, ttl, motion) {
  return (
    !!sample &&
    now - sample.started <= ttl &&
    frameDifference(sample.fingerprint, gray) <= motion
  );
}
export class InstanceAssociator {
  constructor({ maxDistance = 35, maxMissed = 0 } = {}) {
    this.tracker = new CentroidTracker(
      { ...DEFAULT_TRACKING, maxDistance, maxMissed },
      { maxObjects: 2000 },
    );
    this.previous = new Map();
  }
  breakContinuity() {
    this.tracker.breakContinuity();
    this.previous.clear();
  }
  update(cells, context) {
    const { sx, sy, time, calibration } = context;
    const detections = cells.map(({ id, ...c }) => ({
      ...c,
      mask_id: id,
      x: c.x_px * sx,
      y: c.y_px * sy,
      area: c.area_px2 * sx * sy,
    }));
    const associated = this.tracker.update(detections);
    const rows = associated.map((c) => {
      const previous = this.previous.get(c.id),
        dt = previous ? time - previous.time : null;
      const valid = c.status === "matched" && !c.uncertain && dt > 0;
      const step = valid
        ? Math.hypot(c.x - previous.x, c.y - previous.y)
        : null;
      const scale = calibration?.um_per_px;
      const isotropic = Math.abs(sx - sy) < 1e-6;
      const row = {
        ...c,
        object_id: c.id,
        mask_id:
          c.status === "missing" || c.status === "lost" ? null : c.mask_id,
        sample_time_s: time,
        delta_time_s: valid ? dt : null,
        x_px: c.x,
        y_px: c.y,
        area_px2: c.area,
        perimeter_px:
          Number.isFinite(c.perimeter_px) && isotropic
            ? c.perimeter_px * sx
            : null,
        displacement_px: step,
        estimated_velocity_px_s: valid ? step / dt : null,
        area_um2: c.area != null && scale ? c.area * scale ** 2 : null,
        perimeter_um:
          c.perimeter_px != null && scale && isotropic
            ? c.perimeter_px * sx * scale
            : null,
        displacement_um: step != null && scale ? step * scale : null,
        estimated_velocity_um_s: valid && scale ? (step / dt) * scale : null,
        timing_basis:
          "Browser monotonic sample readout; not hardware exposure time",
        identity_status: c.status,
        uncertain: c.uncertain,
        warning: c.warning,
      };
      if (c.x != null && !c.uncertain) this.previous.set(c.id, { x: c.x, y: c.y, time });
      else this.previous.delete(c.id);
      return row;
    });
    return rows;
  }
}
export function instanceCSV(rows) {
  const keys = [
    "run_id",
    "sample",
    "object_id",
    "mask_id",
    "sampled_at",
    "sample_time_s",
    "media_time_s",
    "delta_time_s",
    "timing_basis",
    "identity_status",
    "uncertain",
    "warning",
    "x_px",
    "y_px",
    "area_px2",
    "perimeter_px",
    "perimeter_method",
    "circularity",
    "aspect_ratio",
    "displacement_px",
    "estimated_velocity_px_s",
    "area_um2",
    "perimeter_um",
    "displacement_um",
    "estimated_velocity_um_s",
    "engine",
    "source_sha256",
    "original_sha256",
    "processing_width",
    "processing_height",
    "original_width",
    "original_height",
    "scale_x",
    "scale_y",
    "calibration_json",
    "parameters_json",
  ];
  const quote = (v) => '"' + String(v ?? "").replaceAll('"', '""') + '"';
  return (
    keys.join(",") +
    "\r\n" +
    rows.map((r) => keys.map((k) => quote(r[k])).join(",")).join("\r\n") +
    "\r\n"
  );
}
