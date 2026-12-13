export const GROUPING_METHOD = "peer-standardized-kmeans-1";
export const GROUP_FEATURES = Object.freeze({
  area_px2: "Area (px²)",
  circularity: "Circularity",
  aspect_ratio: "Aspect ratio",
  solidity: "Solidity",
  eccentricity: "Eccentricity",
  entropy_bits: "Intensity entropy (bits)",
  mean_dn: "Mean intensity (DN)",
  glcm_homogeneity: "Texture homogeneity",
});

const squaredDistance = (a, b) => a.reduce((sum, value, i) => sum + (value - b[i]) ** 2, 0);
function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function groupCandidates(objects, features, count) {
  if (!Array.isArray(features) || features.length < 2 || features.length > 6 ||
      new Set(features).size !== features.length || features.some((key) => !Object.hasOwn(GROUP_FEATURES, key)))
    throw new Error("Choose 2–6 different supported measurements.");
  if (!Number.isInteger(count) || count < 2 || count > 6) throw new Error("Choose 2–6 groups.");
  if (objects.length > 2000) throw new Error("Grouping accepts up to 2,000 candidates.");
  const included = objects.filter((row) => !row.excluded && !row.uncertain &&
    features.every((key) => Number.isFinite(row[key]))).sort((a, b) => a.id - b.id);
  if (included.length < count) throw new Error("Too few reviewed or unflagged objects have all selected measurements.");

  const scaling = features.map((key) => {
    const values = included.map((row) => row[key]);
    const mean = average(values);
    const sd = Math.sqrt(average(values.map((value) => (value - mean) ** 2)));
    return { key, mean, sd };
  });
  const active = scaling.filter(({ sd }) => sd > 0);
  if (active.length < 2) throw new Error("Choose two measurements that vary across the included objects.");
  const vectors = included.map((row) => active.map(({ key, mean, sd }) => (row[key] - mean) / sd));
  const centers = [vectors[0].slice()];
  while (centers.length < count) {
    let furthest = null, best = 0;
    for (const vector of vectors) {
      const distance = Math.min(...centers.map((center) => squaredDistance(vector, center)));
      if (distance > best) {
        furthest = vector;
        best = distance;
      }
    }
    if (!furthest) throw new Error("There are fewer distinct measurement profiles than requested groups.");
    centers.push(furthest.slice());
  }

  let membership = [], iteration = 0, converged = false;
  for (; iteration < 50; iteration++) {
    const previous = membership;
    const sums = centers.map(() => new Float64Array(active.length));
    const sizes = centers.map(() => 0);
    membership = vectors.map((vector) => {
      let nearest = 0, best = squaredDistance(vector, centers[0]);
      for (let i = 1; i < centers.length; i++) {
        const distance = squaredDistance(vector, centers[i]);
        if (distance < best) { best = distance; nearest = i; }
      }
      sizes[nearest]++;
      vector.forEach((value, i) => { sums[nearest][i] += value; });
      return nearest;
    });
    if (sizes.some((size) => !size)) throw new Error("A group became empty. Try fewer groups or different measurements.");
    for (let i = 0; i < centers.length; i++) centers[i] = Array.from(sums[i], (value) => value / sizes[i]);
    if (membership.every((value, i) => value === previous[i])) {
      converged = true;
      iteration++;
      break;
    }
  }
  const assignments = included.map((row, i) => ({
    object_id: row.id, group: membership[i] + 1,
    measurements: Object.fromEntries(features.map((key) => [key, row[key]])),
  }));
  const groups = centers.map((center, i) => ({
    id: i + 1, count: membership.filter((id) => id === i).length,
    centroid: Object.fromEntries(active.map(({ key, mean, sd }, j) => [key, mean + center[j] * sd])),
  }));
  return {
    method: GROUPING_METHOD, features, scaling, groups, assignments,
    omitted: objects.length - included.length, converged, iterations: iteration,
    within_group_squared_error: vectors.reduce((sum, value, i) => sum + squaredDistance(value, centers[membership[i]]), 0),
  };
}
