export const FEATURES = Object.freeze({
  area_px2: "Area (px²)", area_um2: "Area (µm²)", perimeter_px: "Perimeter (px)",
  circularity: "Circularity", aspect_ratio: "Aspect ratio", solidity: "Solidity",
  mean_dn: "Mean intensity (DN)", entropy_bits: "Intensity entropy (bits)",
  edge_pair_fraction: "Strong internal edge pair fraction", nearest_neighbor_px: "Nearest neighbor (px)",
  distance_to_frame_px: "Distance to frame (px)", neighbors_within_50_px: "Neighbors within 50 px",
  local_density_per_px2: "Neighborhood density (objects/px²)",
  centroid_x_px: "Centroid X (px)", centroid_y_px: "Centroid Y (px)",
});

export function distribution(values, binCount = 12) {
  const ordered = values.filter(Number.isFinite).sort((a, b) => a - b);
  const n = ordered.length;
  if (!n) return null;
  const quantile = (sorted, fraction) => {
    const pos = (sorted.length - 1) * fraction, i = Math.floor(pos);
    return sorted[i] + (sorted[Math.ceil(pos)] - sorted[i]) * (pos - i);
  };
  const mean = ordered.reduce((sum, value) => sum + value, 0) / n;
  const median = quantile(ordered, 0.5);
  const deviations = ordered.map((value) => Math.abs(value - median)).sort((a, b) => a - b);
  const min = ordered[0], max = ordered[n - 1];
  const bins = Array(min === max ? 1 : binCount).fill(0);
  for (const value of ordered) {
    const index = min === max ? 0 : Math.min(binCount - 1, Math.floor(binCount * (value - min) / (max - min)));
    bins[index]++;
  }
  return {
    n, mean, median, min, max, bins,
    sd: Math.sqrt(ordered.reduce((sum, value) => sum + (value - mean) ** 2, 0) / n),
    q1: quantile(ordered, 0.25), q3: quantile(ordered, 0.75), mad: quantile(deviations, 0.5),
  };
}

export function reviewStatistics(rows, feature, rules = []) {
  const reference = distribution(rows.filter((row) => !row.excluded).map((row) => row[feature]));
  const outliers = new Set();
  if (reference?.n >= 5 && reference.mad > 0)
    for (const row of rows)
      if (!row.excluded && Number.isFinite(row[feature]) &&
        0.67448975 * Math.abs(row[feature] - reference.median) / reference.mad > 3.5)
        outliers.add(row.id);
  const included = rows.filter((row) => !row.excluded && rules.every(({ key, min, max }) =>
    Number.isFinite(row[key]) && row[key] >= min && row[key] <= max));
  return {
    included, outliers, reference, distribution: distribution(included.map((row) => row[feature])),
  };
}
