import { integral, localArea } from "./preprocess.js";

export function otsu(data) {
  const histogram = new Uint32Array(256);
  let total = 0;
  for (const value of data) {
    histogram[value]++;
    total += value;
  }
  let count = 0, sum = 0, best = 0, boundary = null;
  for (let value = 0; value < 255; value++) {
    count += histogram[value];
    sum += value * histogram[value];
    const remainder = data.length - count;
    if (!count || !remainder) continue;
    const difference = sum / count - (total - sum) / remainder;
    const variance = count * remainder * difference ** 2;
    if (variance > best) {
      best = variance;
      boundary = value;
    }
  }
  return boundary;
}

export function threshold(data, { width, height }, { method, value, polarity, radius, offset }) {
  const boundary = method === "otsu" ? otsu(data) : value;
  if (boundary === null && method === "otsu") return { pixels: new Uint8Array(data.length), boundary };
  const sum = method === "adaptive" ? integral(data, width, height) : null;
  const pixels = data.map((pixel, i) => {
    const x = i % width, y = Math.floor(i / width);
    const local = sum ? sum(x, y, radius) / localArea(x, y, radius, width, height) : boundary;
    if (sum) return polarity === "dark" ? Number(pixel < local - offset) : Number(pixel > local + offset);
    return polarity === "dark" ? Number(pixel <= local) : Number(pixel > local);
  });
  return { pixels, boundary: sum ? null : boundary };
}

export function morph(data, dimensions, { operation, radius }) {
  const { width, height } = dimensions;
  const apply = (input, dilate) => {
    const sum = integral(input, width, height);
    const size = (2 * radius + 1) ** 2;
    return input.map((_, i) => {
      const count = sum(i % width, Math.floor(i / width), radius);
      return dilate ? Number(count > 0) : Number(count === size);
    });
  };
  if (operation === "dilate") return apply(data, true);
  if (operation === "erode") return apply(data, false);
  if (operation === "open") return apply(apply(data, false), true);
  if (operation === "close") return apply(apply(data, true), false);
  const eroded = apply(data, false);
  return apply(data, true).map((value, i) => value - eroded[i]);
}

const cardinal = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const adjacent = [...cardinal, [-1, -1], [1, -1], [-1, 1], [1, 1]];

function visitNeighbors(i, width, height, neighbors, visit) {
  const x = i % width, y = Math.floor(i / width);
  for (const [dx, dy] of neighbors) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && nx < width && ny >= 0 && ny < height) visit(ny * width + nx);
  }
}

export function components(mask, { width, height }, { connectivity }) {
  const neighbors = connectivity === 8 ? adjacent : cardinal;
  const pixels = new Uint32Array(mask.length);
  const queue = new Uint32Array(mask.length);
  let count = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || pixels[i]) continue;
    count++;
    queue[0] = i;
    pixels[i] = count;
    let end = 1;
    const visit = (next) => {
      if (!mask[next] || pixels[next]) return;
      pixels[next] = count;
      queue[end++] = next;
    };
    for (let start = 0; start < end; start++)
      visitNeighbors(queue[start], width, height, neighbors, visit);
  }
  return { pixels, count };
}

export function fillHoles(mask, { width, height }, { connectivity }) {
  const neighbors = connectivity === 8 ? cardinal : adjacent;
  const outside = new Uint8Array(mask.length);
  const queue = new Uint32Array(mask.length);
  let end = 0;
  const visit = (i) => {
    if (mask[i] || outside[i]) return;
    outside[i] = 1;
    queue[end++] = i;
  };
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  for (let start = 0; start < end; start++)
    visitNeighbors(queue[start], width, height, neighbors, visit);
  return outside.map((value) => 1 - value);
}

export function distanceMap(mask, { width, height }) {
  const distances = new Uint16Array(mask.length);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const x = i % width, y = Math.floor(i / width);
    distances[i] = Math.min(x ? distances[i - 1] + 1 : 1, y ? distances[i - width] + 1 : 1);
  }
  for (let i = mask.length - 1; i >= 0; i--) {
    if (!mask[i]) continue;
    const x = i % width, y = Math.floor(i / width);
    distances[i] = Math.min(distances[i], x + 1 < width ? distances[i + 1] + 1 : 1,
      y + 1 < height ? distances[i + width] + 1 : 1);
  }
  return distances;
}

export function watershed(mask, dimensions, { connectivity, coreFraction }) {
  const { width, height } = dimensions;
  const distance = distanceMap(mask, dimensions);
  const foreground = components(mask, dimensions, { connectivity });
  const maxima = new Uint16Array(foreground.count + 1);
  for (let i = 0; i < mask.length; i++)
    maxima[foreground.pixels[i]] = Math.max(maxima[foreground.pixels[i]], distance[i]);
  const core = mask.map((value, i) =>
    Number(value && distance[i] >= maxima[foreground.pixels[i]] * coreFraction));
  const { pixels, count } = components(core, dimensions, { connectivity });
  const markers = pixels.slice();
  const neighbors = connectivity === 8 ? adjacent : cardinal;
  // Flood the inverted distance surface in descending distance order. FIFO
  // within a level resolves plateaus from the nearest queued front.
  const levels = Math.ceil(Math.min(width, height) / 2) + 1;
  const heads = new Int32Array(levels).fill(-1), tails = heads.slice();
  const links = new Int32Array(mask.length);
  const enqueue = (index, level) => {
    if (tails[level] < 0) heads[level] = index;
    else links[tails[level]] = index;
    tails[level] = index;
    links[index] = -1;
  };
  for (let i = 0; i < pixels.length; i++)
    if (pixels[i]) enqueue(i, distance[i]);
  for (let level = levels - 1; level > 0; level--) {
    let label;
    const visit = (next) => {
      if (!mask[next] || pixels[next]) return;
      pixels[next] = label;
      enqueue(next, Math.min(level, distance[next]));
    };
    while (heads[level] >= 0) {
      const i = heads[level];
      heads[level] = links[i];
      if (heads[level] < 0) tails[level] = -1;
      label = pixels[i];
      visitNeighbors(i, width, height, neighbors, visit);
    }
  }
  return { pixels, count, distance, markers };
}

export function filterLabels({ pixels, count }, { width, height }, { minArea, maxArea, excludeEdge }) {
  const areas = new Uint32Array(count + 1);
  const edges = new Uint8Array(count + 1);
  for (let i = 0; i < pixels.length; i++) {
    const label = pixels[i];
    if (!label) continue;
    areas[label]++;
    if (i < width || i >= pixels.length - width || i % width === 0 || i % width === width - 1)
      edges[label] = 1;
  }
  const ids = new Uint32Array(count + 1);
  let retained = 0;
  for (let label = 1; label <= count; label++)
    if (areas[label] >= minArea && areas[label] <= maxArea && !(excludeEdge && edges[label]))
      ids[label] = ++retained;
  return { pixels: pixels.map((label) => ids[label]), count: retained };
}

export function outline(labels, { width }) {
  return Uint8Array.from(labels, (label, i) => {
    if (!label) return 0;
    return Number(i % width === 0 || i % width === width - 1 ||
      labels[i - 1] !== label || labels[i + 1] !== label ||
      labels[i - width] !== label || labels[i + width] !== label);
  });
}

export function maskMeasurements(mask, original) {
  let area = 0, sum = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    area++;
    sum += original[i];
  }
  return { area_px2: area, integrated_dn: sum, mean_dn: area ? sum / area : null };
}
