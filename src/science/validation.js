export const MATCH_METHOD = "maximum-cardinality-overlap-v1";

export function compareMasks(prediction, reference, threshold = 0.5) {
  if (!(prediction instanceof Uint32Array) || !(reference instanceof Uint32Array) ||
      !prediction.length || prediction.length !== reference.length)
    throw new Error("Prediction and reference must share a nonempty raster.");
  if (!(threshold >= 0.1 && threshold <= 1)) throw new Error("Choose an IoU threshold from 0.1 to 1.");
  const pAreas = new Map(), rAreas = new Map(), overlaps = new Map();
  let pPixels = 0, rPixels = 0, intersection = 0;
  for (let i = 0; i < prediction.length; i++) {
    const p = prediction[i], r = reference[i];
    if (p) {
      pPixels++;
      pAreas.set(p, (pAreas.get(p) ?? 0) + 1);
    }
    if (r) {
      rPixels++;
      rAreas.set(r, (rAreas.get(r) ?? 0) + 1);
    }
    if (p && r) {
      intersection++;
      if (!overlaps.has(p)) overlaps.set(p, new Map());
      const edges = overlaps.get(p);
      edges.set(r, (edges.get(r) ?? 0) + 1);
    }
  }
  const eligible = new Map();
  for (const [p, edges] of overlaps) {
    const neighbors = [...edges].map(([r, count]) => ({
      reference_id: r, iou: count / (pAreas.get(p) + rAreas.get(r) - count),
    })).filter((edge) => edge.iou >= threshold)
      .sort((a, b) => b.iou - a.iou || a.reference_id - b.reference_id);
    eligible.set(p, neighbors);
  }
  const assignments = new Map();
  function augment(p, visited) {
    for (const edge of eligible.get(p) ?? []) {
      if (visited.has(edge.reference_id)) continue;
      visited.add(edge.reference_id);
      const previous = assignments.get(edge.reference_id);
      if (!previous || augment(previous.prediction_id, visited)) {
        assignments.set(edge.reference_id, { prediction_id: p, ...edge });
        return true;
      }
    }
    return false;
  }
  for (const p of [...eligible.keys()].sort((a, b) => a - b)) augment(p, new Set());
  const matches = [...assignments.values()].sort((a, b) => a.prediction_id - b.prediction_id);
  const matched = new Set(matches.map((pair) => pair.prediction_id));
  const falseDetections = [...pAreas.keys()].filter((id) => !matched.has(id));
  const missed = [...rAreas.keys()].filter((id) => !assignments.has(id));
  const tp = matches.length, fp = falseDetections.length, fn = missed.length;
  const countError = Math.abs(pAreas.size - rAreas.size);
  const divide = (a, b) => b ? a / b : null;
  return {
    method: MATCH_METHOD, threshold, tp, fp, fn, matches, false_detections: falseDetections, missed,
    precision: divide(tp, tp + fp), recall: divide(tp, tp + fn), f1: divide(2 * tp, 2 * tp + fp + fn),
    absolute_count_error: countError, relative_count_error: divide(countError, rAreas.size),
    pixel_iou: divide(intersection, pPixels + rPixels - intersection),
    pixel_dice: divide(2 * intersection, pPixels + rPixels),
  };
}

export const NOTEBOOK_FIELDS = [
  "Research question", "Hypothesis", "Specimen", "Sample preparation", "Imaging conditions",
  "Analysis workflow", "Observations", "Measurements", "Unexpected results", "Sources of uncertainty",
  "Conclusions", "References",
];

export const SCIENTIFIC_SESSION_LIMIT = 128 * 1024 * 1024;

export function readScientificSession(text, image, engine) {
  const saved = JSON.parse(text);
  if (saved?.schema !== "peer-scientific-session" || saved.version !== 1)
    throw new Error("Choose a version 1 Peer scientific session.");
  const source = saved.image;
  if (!source || source.encoded_sha256 !== image.encoded_sha256 || source.raster?.sha256 !== image.raster.sha256 ||
      source.raster.width !== image.raster.width || source.raster.height !== image.raster.height)
    throw new Error("Open the matching original image in Workspace before restoring this session.");
  if (saved.report?.engine !== engine) throw new Error("The recorded workflow engine differs from this version.");
  if (saved.calibration && (saved.calibration.raster_sha256 !== image.raster.sha256 ||
      ![saved.calibration.x_um_per_px, saved.calibration.y_um_per_px].every((n) => Number.isFinite(n) && n > 0)))
    throw new Error("Saved calibration does not apply to this raster.");
  if (!Array.isArray(saved.edits) || !Array.isArray(saved.annotation?.edits) || saved.annotation.edits.length > 200 ||
      !saved.label_checksums || !["automatic", "corrected"].every((key) => /^[0-9a-f]{64}$/.test(saved.label_checksums[key])))
    throw new Error("The session lacks a valid correction journal or mask checksums.");
  return {
    ...saved,
    notebook: Object.fromEntries(NOTEBOOK_FIELDS.map((key) => [key, String(saved.notebook?.[key] ?? "").slice(0, 8000)])),
    calibration: saved.calibration && { ...saved.calibration, image_id: image.id },
  };
}
