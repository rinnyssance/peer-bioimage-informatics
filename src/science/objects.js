import { calibratedArea } from "./calibration.js";

export const OBJECT_LIMIT = 2000;
export const OBJECT_METHOD_VERSION = "peer-object-measurements-1";

const cross = (a, b, c) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function appendHull(chain, point, sign) {
  while (chain.length > 1 && sign * cross(chain.at(-2), chain.at(-1), point) <= 0)
    chain.pop();
  chain.push(point);
}

function finishRow(region) {
  for (const x of region.left === region.right ? [region.left] : [region.left, region.right]) {
    const point = [x, region.row];
    appendHull(region.upper, point, 1);
    appendHull(region.lower, point, -1);
  }
}

function footprintHull(region) {
  finishRow(region);
  const points = [...region.upper, ...region.lower].flatMap(([x, y]) =>
    [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]);
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const lower = [], upper = [];
  for (const point of points) appendHull(lower, point, 1);
  for (let i = points.length - 1; i >= 0; i--) appendHull(upper, points[i], 1);
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

function feret(hull, sx, sy) {
  let maximum = 0;
  for (let a = 0; a < hull.length; a++)
    for (let b = a + 1; b < hull.length; b++) {
      const dx = (hull[a][0] - hull[b][0]) * sx, dy = (hull[a][1] - hull[b][1]) * sy;
      maximum = Math.max(maximum, dx * dx + dy * dy);
    }
  return Math.sqrt(maximum);
}

function axes(vx, vy, covariance) {
  const spread = Math.hypot(vx - vy, 2 * covariance);
  const major = Math.sqrt(Math.max(0, (vx + vy + spread) / 2)) * 4;
  const minor = Math.sqrt(Math.max(0, (vx + vy - spread) / 2)) * 4;
  return { major, minor, orientation: spread > 1e-12 ?
    ((Math.atan2(2 * covariance, vx - vy) * 90 / Math.PI) + 180) % 180 : null };
}

function blankRegion(x, y) {
  return {
    area: 0, sx: 0, sy: 0, xx: 0, yy: 0, xy: 0, minX: x, maxX: x, minY: y,
    row: y, left: x, right: x, upper: [], lower: [], horizontal: 0, vertical: 0,
    sum: 0, squared: 0, histogram: new Uint32Array(256),
    backgroundSum: 0, backgroundN: 0, pairs: 0, contrast: 0, homogeneity: 0, edges: 0,
  };
}

function addPair(region, a, b) {
  const delta = a - b;
  region.pairs++;
  region.contrast += delta * delta;
  region.homogeneity += 1 / (1 + delta * delta);
  region.edges += Number(Math.abs(delta) >= 16);
}

function addBackground(regions, first, second, third, fourth, value) {
  if (!(first || second || third || fourth)) return;
  const add = (id) => {
    if (!id) return;
    const region = regions.get(id);
    region.backgroundSum += value;
    region.backgroundN++;
  };
  add(first);
  if (second !== first) add(second);
  if (third !== first && third !== second) add(third);
  if (fourth !== first && fourth !== second && fourth !== third) add(fourth);
}

function intensity(region) {
  let min = null, max = null, median = 0, before = 0, entropy = 0;
  const ranks = [Math.floor((region.area - 1) / 2), Math.floor(region.area / 2)];
  for (let dn = 0; dn < 256; dn++) {
    const count = region.histogram[dn];
    if (!count) continue;
    min ??= dn;
    max = dn;
    for (const rank of ranks) if (rank >= before && rank < before + count) median += dn / 2;
    before += count;
    const p = count / region.area;
    entropy -= p * Math.log2(p);
  }
  const mean = region.sum / region.area;
  const variance = Math.max(0, region.squared / region.area - mean ** 2);
  const background = region.backgroundN ? region.backgroundSum / region.backgroundN : null;
  return {
    mean_dn: mean, median_dn: median, min_dn: min, max_dn: max,
    sd_dn: Math.sqrt(variance), integrated_dn: region.sum, variance_dn2: variance,
    local_background_dn: background, local_background_px: region.backgroundN,
    corrected_mean_dn: background === null ? null : mean - background,
    corrected_integrated_dn: background === null ? null : region.sum - background * region.area,
    entropy_bits: entropy, glcm_contrast_dn2: region.pairs ? region.contrast / region.pairs : null,
    glcm_homogeneity: region.pairs ? region.homogeneity / region.pairs : null,
    texture_pair_count: region.pairs, edge_pair_fraction: region.pairs ? region.edges / region.pairs : null,
  };
}

function geometry(id, region, width, height, calibration) {
  const { area, horizontal, vertical } = region;
  const hull = footprintHull(region);
  let doubleHullArea = 0;
  for (let i = 0; i < hull.length; i++) {
    const [x, y] = hull[i], [nextX, nextY] = hull[(i + 1) % hull.length];
    doubleHullArea += x * nextY - y * nextX;
  }
  const hullArea = Math.abs(doubleHullArea) / 2;
  const x = region.sx / area, y = region.sy / area;
  const vx = region.xx / area - x * x, vy = region.yy / area - y * y;
  const covariance = region.xy / area - x * y;
  const { major, minor, orientation } = axes(vx, vy, covariance);
  const perimeter = horizontal + vertical;
  const edgeDistance = Math.min(region.minX, width - region.maxX - 1, region.minY, height - region.row - 1);
  const result = {
    id, area_px2: area, perimeter_px: perimeter, hull_area_px2: hullArea,
    feret_px: feret(hull, 1, 1), equivalent_diameter_px: 2 * Math.sqrt(area / Math.PI),
    major_axis_px: major, minor_axis_px: minor, orientation_deg: orientation,
    circularity: 4 * Math.PI * area / perimeter ** 2, solidity: area / hullArea,
    aspect_ratio: minor ? major / minor : null, eccentricity: major ? Math.sqrt(1 - (minor / major) ** 2) : null,
    centroid_x_px: x, centroid_y_px: y,
    bbox: [region.minX, region.minY, region.maxX + 1, region.row + 1],
    distance_to_frame_px: edgeDistance, edge_truncated: edgeDistance === 0,
  };
  if (!calibration) return result;
  const sx = calibration.x_um_per_px, sy = calibration.y_um_per_px;
  const physical = axes(vx * sx ** 2, vy * sy ** 2, covariance * sx * sy);
  const physicalArea = calibratedArea(area, calibration);
  return {
    ...result, centroid_x_um: x * sx, centroid_y_um: y * sy,
    area_um2: physicalArea, perimeter_um: horizontal * sx + vertical * sy,
    hull_area_um2: calibratedArea(hullArea, calibration), feret_um: feret(hull, sx, sy),
    major_axis_um: physical.major, minor_axis_um: physical.minor,
    orientation_calibrated_deg: physical.orientation,
    equivalent_diameter_um: 2 * Math.sqrt(physicalArea / Math.PI),
    distance_to_frame_um: Math.min(region.minX * sx, (width - region.maxX - 1) * sx,
      region.minY * sy, (height - region.row - 1) * sy),
  };
}

export function measureObjects(labels, original, { width, height }, calibration, review = new Map()) {
  const regions = new Map();
  for (let i = 0; i < labels.length; i++) {
    const id = labels[i];
    if (!id) continue;
    const x = i % width, y = Math.floor(i / width), dn = original[i];
    let region = regions.get(id);
    if (!region) {
      if (regions.size === OBJECT_LIMIT) throw new Error("Detailed object analysis supports up to " + OBJECT_LIMIT + " candidates.");
      region = blankRegion(x, y);
      regions.set(id, region);
    }
    if (y !== region.row) {
      finishRow(region);
      Object.assign(region, { row: y, left: x, right: x });
    }
    region.right = x;
    region.minX = Math.min(region.minX, x);
    region.maxX = Math.max(region.maxX, x);
    region.area++;
    region.sx += x + 0.5;
    region.sy += y + 0.5;
    region.xx += (x + 0.5) ** 2;
    region.yy += (y + 0.5) ** 2;
    region.xy += (x + 0.5) * (y + 0.5);
    region.sum += dn;
    region.squared += dn * dn;
    region.histogram[dn]++;
    const right = x + 1 < width && labels[i + 1] === id;
    const bottom = y + 1 < height && labels[i + width] === id;
    region.vertical += Number(!x || labels[i - 1] !== id) + Number(!right);
    region.horizontal += Number(!y || labels[i - width] !== id) + Number(!bottom);
    if (right) addPair(region, dn, original[i + 1]);
    if (bottom) addPair(region, dn, original[i + width]);
  }
  for (let i = 0; i < labels.length; i++) {
    if (labels[i]) continue;
    const x = i % width, y = Math.floor(i / width);
    addBackground(regions, x ? labels[i - 1] : 0, x + 1 < width ? labels[i + 1] : 0,
      y ? labels[i - width] : 0, y + 1 < height ? labels[i + width] : 0, original[i]);
  }
  const rows = [...regions].map(([id, region]) => ({
    ...geometry(id, region, width, height, calibration), ...intensity(region),
    ...(review.get(id) ?? { uncertain: false, excluded: false, disposition: "candidate" }),
  }));
  const neighborhood = 50;
  for (const row of rows) {
    let nearest = Infinity, nearestPhysical = Infinity, neighbors = 0;
    for (const other of rows) {
      if (other === row) continue;
      const dx = row.centroid_x_px - other.centroid_x_px, dy = row.centroid_y_px - other.centroid_y_px;
      const distance = Math.hypot(dx, dy);
      nearest = Math.min(nearest, distance);
      neighbors += Number(distance <= neighborhood);
      if (calibration) nearestPhysical = Math.min(nearestPhysical,
        Math.hypot(dx * calibration.x_um_per_px, dy * calibration.y_um_per_px));
    }
    row.nearest_neighbor_px = Number.isFinite(nearest) ? nearest : null;
    if (calibration) row.nearest_neighbor_um = Number.isFinite(nearestPhysical) ? nearestPhysical : null;
    row.neighbors_within_50_px = neighbors;
    row.local_density_per_px2 = neighbors / (Math.PI * neighborhood ** 2);
  }
  return rows.sort((a, b) => a.id - b.id);
}
