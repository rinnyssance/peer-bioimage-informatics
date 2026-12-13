import { pixelSize } from "../core.js";

export function axisCalibration({ x, y, unit, method, source, imageId, checksum }) {
  if (![x, y].every((value) => typeof value === "number" && Number.isFinite(value) && value > 0))
    throw new Error("Enter a positive finite pixel size for each axis.");
  if (!["manual", "scale_bar", "stage_micrometer", "verified_metadata"].includes(method))
    throw new Error("Select how the calibration was established.");
  if (!source?.trim() || !imageId || !checksum)
    throw new Error("Record the calibration evidence and link it to the current image.");
  const xScale = pixelSize(x, unit), yScale = pixelSize(y, unit);
  const pixelArea = xScale * yScale;
  if (!Number.isFinite(pixelArea) || pixelArea <= 0)
    throw new Error("Pixel area is outside the supported range.");
  return { x_um_per_px: xScale, y_um_per_px: yScale, method, source: source.trim(),
    image_id: imageId, raster_sha256: checksum, input: { x, y, unit } };
}

export function calibratedLength(dx, dy, calibration) {
  return calibration ? Math.hypot(dx * calibration.x_um_per_px, dy * calibration.y_um_per_px) : null;
}

export function calibratedArea(area, calibration) {
  if (!calibration) return null;
  const physical = area * (calibration.x_um_per_px * calibration.y_um_per_px);
  if (!Number.isFinite(physical)) throw new Error("Physical area is outside the supported range.");
  return physical;
}
