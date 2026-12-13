const byte = (value) => Math.round(Math.max(0, Math.min(255, value)));

export function channelImage({ rgba, width, height }, { channel }) {
  const index = ["red", "green", "blue"].indexOf(channel);
  return Uint8Array.from({ length: width * height }, (_, i) => {
    const offset = i * 4;
    return index >= 0 ? rgba[offset + index] :
      byte(0.299 * rgba[offset] + 0.587 * rgba[offset + 1] + 0.114 * rgba[offset + 2]);
  });
}

export function gaussian(data, { width, height }, { sigma }) {
  if (!sigma) return data.slice();
  const radius = Math.ceil(3 * sigma);
  const weights = Array.from({ length: radius * 2 + 1 }, (_, i) =>
    Math.exp(-(((i - radius) / sigma) ** 2) / 2));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const horizontal = new Float32Array(data.length);
  const result = new Uint8Array(data.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++)
        sum += weights[k + radius] * data[y * width + Math.max(0, Math.min(width - 1, x + k))];
      horizontal[y * width + x] = sum / total;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++)
        sum += weights[k + radius] * horizontal[Math.max(0, Math.min(height - 1, y + k)) * width + x];
      result[y * width + x] = byte(sum / total);
    }
  }
  return result;
}

export function median(data, { width, height }, { radius }) {
  const size = (2 * radius + 1) ** 2;
  const window = new Uint8Array(size);
  return data.map((_, i) => {
    const x = i % width, y = Math.floor(i / width);
    let count = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      const row = Math.max(0, Math.min(height - 1, y + dy)) * width;
      for (let dx = -radius; dx <= radius; dx++)
        window[count++] = data[row + Math.max(0, Math.min(width - 1, x + dx))];
    }
    return window.sort()[size >> 1];
  });
}

export function integral(data, width, height) {
  const stride = width + 1;
  const sums = new Uint32Array(stride * (height + 1));
  for (let y = 1; y <= height; y++) {
    let row = 0;
    for (let x = 1; x <= width; x++) {
      row += data[(y - 1) * width + x - 1];
      sums[y * stride + x] = sums[(y - 1) * stride + x] + row;
    }
  }
  return (x, y, radius) => {
    const x0 = Math.max(0, x - radius), x1 = Math.min(width, x + radius + 1);
    const y0 = Math.max(0, y - radius), y1 = Math.min(height, y + radius + 1);
    return sums[y1 * stride + x1] - sums[y0 * stride + x1] -
      sums[y1 * stride + x0] + sums[y0 * stride + x0];
  };
}

export function localArea(x, y, radius, width, height) {
  return (Math.min(width, x + radius + 1) - Math.max(0, x - radius)) *
    (Math.min(height, y + radius + 1) - Math.max(0, y - radius));
}

export function background(data, { width, height }, { radius, method }) {
  const sum = integral(data, width, height);
  const average = data.reduce((total, value) => total + value, 0) / data.length;
  return data.map((value, i) => {
    const x = i % width, y = Math.floor(i / width);
    const local = sum(x, y, radius) / localArea(x, y, radius, width, height);
    return method === "divide" ? byte(local ? value * average / local : value) :
      byte(value - local + 128);
  });
}

export function normalize(data) {
  let min = 255, max = 0;
  for (const value of data) {
    min = Math.min(value, min);
    max = Math.max(value, max);
  }
  return max === min ? data.slice() : data.map((value) => byte(255 * (value - min) / (max - min)));
}

export function equalize(data, { width, height }, { tile, clip }) {
  const columns = Math.ceil(width / tile), rows = Math.ceil(height / tile);
  const maps = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const histogram = new Uint32Array(256);
      const right = Math.min(width, (col + 1) * tile);
      const bottom = Math.min(height, (row + 1) * tile);
      for (let y = row * tile; y < bottom; y++)
        for (let x = col * tile; x < right; x++) histogram[data[y * width + x]]++;
      const count = (bottom - row * tile) * (right - col * tile);
      const limit = Math.max(1, Math.floor(clip * count / 256));
      let excess = 0;
      for (let k = 0; k < 256; k++) {
        excess += Math.max(0, histogram[k] - limit);
        histogram[k] = Math.min(limit, histogram[k]);
      }
      let running = 0;
      maps.push(Uint8Array.from(histogram, (value, k) => {
        const remainder = excess % 256;
        const distributed = Math.floor((k + 1) * remainder / 256) - Math.floor(k * remainder / 256);
        running += value + Math.floor(excess / 256) + distributed;
        return byte(255 * running / count);
      }));
    }
  }
  const locate = (coordinate, extent, tiles) => {
    const low = Math.max(0, Math.min(tiles - 1, Math.floor((coordinate + 0.5) / tile - 0.5)));
    const high = Math.min(tiles - 1, low + 1);
    const center = (index) => (index * tile + Math.min(extent, (index + 1) * tile)) / 2;
    const weight = low === high ? 0 : Math.max(0, Math.min(1,
      (coordinate + 0.5 - center(low)) / (center(high) - center(low))));
    return [low, high, weight];
  };
  const xs = Array.from({ length: width }, (_, x) => locate(x, width, columns));
  const ys = Array.from({ length: height }, (_, y) => locate(y, height, rows));
  return data.map((value, i) => {
    const [left, right, fx] = xs[i % width], [top, bottom, fy] = ys[Math.floor(i / width)];
    const upper = maps[top * columns + left][value] * (1 - fx) + maps[top * columns + right][value] * fx;
    const lower = maps[bottom * columns + left][value] * (1 - fx) + maps[bottom * columns + right][value] * fx;
    return byte(upper * (1 - fy) + lower * fy);
  });
}

export function sharpen(data, dimensions, { sigma, amount }) {
  const blurry = gaussian(data, dimensions, { sigma });
  return data.map((value, i) => byte(value + amount * (value - blurry[i])));
}

export function quality(data, { width, height }) {
  let squared = 0, count = 0, saturated = 0;
  const laplace = new Uint32Array(1021);
  for (let i = 0; i < data.length; i++) {
    const value = data[i], x = i % width, y = Math.floor(i / width);
    saturated += Number(value === 0 || value === 255);
    if (!x || !y || x === width - 1 || y === height - 1) continue;
    const residual = 4 * value - data[i - 1] - data[i + 1] - data[i - width] - data[i + width];
    laplace[Math.abs(residual)]++;
    squared += residual * residual;
    count++;
  }
  let middle = 0, running = 0;
  while (count && running + laplace[middle] <= (count - 1) / 2) running += laplace[middle++];
  return {
    laplacian_mean_square_dn2: count ? squared / count : null,
    noise_proxy_dn: count ? middle / (0.67449 * Math.sqrt(20)) : null,
    saturated_fraction: saturated / data.length,
  };
}
