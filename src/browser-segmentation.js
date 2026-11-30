import { loadOpenCV } from "./tracking-opencv.js";
import { sha256 } from "./session.js";

export const BROWSER_ENGINE = "peer-opencv-instances-1";

function png(width, height, pixel) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  const image = context.createImageData(width, height);
  for (let i = 0; i < width * height; i++) pixel(image.data, i * 4, i);
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

function measure(labels, width, height, options) {
  const regions = new Map();
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i];
    if (label <= 0) continue;
    const x = i % width,
      y = Math.floor(i / width);
    let r = regions.get(label);
    if (!r) {
      r = {
        area: 0,
        x: 0,
        y: 0,
        xx: 0,
        yy: 0,
        xy: 0,
        perimeter: 0,
        border: false,
        left: x,
        top: y,
        right: x,
        bottom: y,
      };
      regions.set(label, r);
    }
    r.area++;
    r.x += x;
    r.y += y;
    r.xx += x * x;
    r.yy += y * y;
    r.xy += x * y;
    r.left = Math.min(r.left, x);
    r.top = Math.min(r.top, y);
    r.right = Math.max(r.right, x);
    r.bottom = Math.max(r.bottom, y);
    r.border ||=
      x <= options.left ||
      y <= options.top ||
      x >= options.right - 1 ||
      y >= options.bottom - 1;
    r.perimeter +=
      Number(x === 0 || labels[i - 1] !== label) +
      Number(x === width - 1 || labels[i + 1] !== label) +
      Number(y === 0 || labels[i - width] !== label) +
      Number(y === height - 1 || labels[i + width] !== label);
  }
  const cells = [],
    mapping = new Map();
  for (const [label, r] of regions) {
    if (
      r.area < options.min_area ||
      r.area > options.max_area ||
      (options.exclude_border && r.border)
    )
      continue;
    if (cells.length === 2000)
      throw new Error(
        "More than 2,000 candidates. Increase minimum area or select a smaller region.",
      );
    const id = cells.length + 1;
    mapping.set(label, id);
    const x = r.x / r.area,
      y = r.y / r.area;
    const vx = r.xx / r.area - x * x,
      vy = r.yy / r.area - y * y;
    const spread = Math.hypot(vx - vy, 2 * (r.xy / r.area - x * y));
    const minor = vx + vy - spread;
    cells.push({
      id,
      x_px: x,
      y_px: y,
      area_px2: r.area,
      perimeter_px: r.perimeter,
      perimeter_method: "Four-neighbor exposed pixel edges",
      circularity: (4 * Math.PI * r.area) / (r.perimeter * r.perimeter),
      aspect_ratio: minor > 0 ? Math.sqrt((vx + vy + spread) / minor) : null,
      bbox: [r.top, r.left, r.bottom + 1, r.right + 1],
      review: ["Unreviewed experimental candidate"],
    });
  }
  return {
    cells,
    labels: Uint16Array.from(labels, (label) => mapping.get(label) ?? 0),
  };
}

function encodeRuns(labels) {
  const result = [];
  let label = labels[0],
    count = 0;
  for (const pixel of labels) {
    if (pixel !== label) {
      result.push([label, count]);
      label = pixel;
      count = 0;
    }
    count++;
  }
  result.push([label, count]);
  return result;
}

export async function segmentBrowser(
  canvas,
  blob,
  parameters,
  { diagnostics = false, signal } = {},
) {
  const { cv } = await loadOpenCV();
  signal?.throwIfAborted();
  const sourceHash = await sha256(await blob.arrayBuffer());
  signal?.throwIfAborted();
  const started = performance.now(),
    width = canvas.width,
    height = canvas.height;
  if (width * height > 4e6)
    throw new Error("Browser segmentation accepts at most 4 MP.");
  const owned = [];
  const own = (mat) => {
    owned.push(mat);
    return mat;
  };
  try {
    const input = own(
      cv.matFromImageData(
        canvas.getContext("2d").getImageData(0, 0, width, height),
      ),
    );
    const gray = own(new cv.Mat(height, width, cv.CV_8UC1)),
      mask = own(new cv.Mat());
    const p = parameters;
    const channel = ["red", "green", "blue"].indexOf(p.channel);
    let min = 255,
      max = 0;
    if (channel < 0) cv.cvtColor(input, gray, cv.COLOR_RGBA2GRAY);
    const grayPixels = gray.data;
    if (channel >= 0) {
      const rgba = input.data;
      for (let i = 0; i < grayPixels.length; i++)
        grayPixels[i] = rgba[i * 4 + channel];
    }
    for (const value of grayPixels) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    if (max === min)
      throw new Error("No usable intensity variation in this sample.");
    for (let i = 0; i < grayPixels.length; i++)
      grayPixels[i] = Math.round(
        255 * ((grayPixels[i] - min) / (max - min)) ** p.gamma,
      );
    if (p.sigma > 0) {
      const kernel = 2 * Math.ceil(2 * p.sigma) + 1;
      cv.GaussianBlur(gray, gray, new cv.Size(kernel, kernel), p.sigma);
    }
    const polarity =
      p.preset === "dark" ? cv.THRESH_BINARY_INV : cv.THRESH_BINARY;
    const automatic = p.threshold_mode === "otsu" || p.threshold === -1;
    const threshold =
      p.threshold_mode === "adaptive"
        ? (cv.adaptiveThreshold(
            gray,
            mask,
            255,
            cv.ADAPTIVE_THRESH_GAUSSIAN_C,
            polarity,
            p.adaptive_block || 35,
            3,
          ),
          null)
        : cv.threshold(
            gray,
            mask,
            automatic ? 0 : 255 * p.threshold,
            255,
            polarity | (automatic ? cv.THRESH_OTSU : 0),
          ) / 255;
    for (const [operation, radius] of [
      [cv.MORPH_OPEN, p.open_radius],
      [cv.MORPH_CLOSE, p.close_radius],
    ]) {
      if (!radius) continue;
      const kernel = own(
        cv.getStructuringElement(
          cv.MORPH_ELLIPSE,
          new cv.Size(2 * radius + 1, 2 * radius + 1),
        ),
      );
      cv.morphologyEx(mask, mask, operation, kernel);
    }
    const [left, top, right, bottom] = (p.roi || [0, 0, 1, 1]).map((value, i) =>
      Math.floor(value * (i % 2 === 0 ? width : height)),
    );
    let foreground = 0;
    const foregroundPixels = mask.data;
    for (let i = 0; i < foregroundPixels.length; i++) {
      const x = i % width,
        y = Math.floor(i / width);
      if (x < left || x >= right || y < top || y >= bottom)
        foregroundPixels[i] = 0;
      foreground += Number(foregroundPixels[i] !== 0);
    }
    const components = own(new cv.Mat());
    const componentCount =
      cv.connectedComponents(mask, components, 8, cv.CV_32S) - 1;
    let assigned = components.data32S,
      seeds = componentCount;
    if (p.preset !== "interiors" && componentCount) {
      const distance = own(new cv.Mat());
      cv.distanceTransform(mask, distance, cv.DIST_L2, 5);
      const cores = own(new cv.Mat(height, width, cv.CV_8UC1));
      assigned = components.data32S;
      const distances = distance.data32F,
        corePixels = cores.data;
      const maxima = new Float32Array(componentCount + 1);
      for (let i = 0; i < assigned.length; i++)
        maxima[assigned[i]] = Math.max(maxima[assigned[i]], distances[i]);
      const coreFraction = Math.max(
        0.35,
        Math.min(0.85, 0.45 + (p.seed_distance || 8) / 100),
      );
      for (let i = 0; i < assigned.length; i++)
        corePixels[i] =
          assigned[i] && distances[i] >= maxima[assigned[i]] * coreFraction
            ? 255
            : 0;
      const markers = own(new cv.Mat()),
        rgb = own(new cv.Mat());
      seeds = cv.connectedComponents(cores, markers, 8, cv.CV_32S) - 1;
      const markerPixels = markers.data32S,
        maskPixels = mask.data;
      for (let i = 0; i < markerPixels.length; i++)
        markerPixels[i] = maskPixels[i]
          ? markerPixels[i]
            ? markerPixels[i] + 1
            : 0
          : 1;
      cv.cvtColor(input, rgb, cv.COLOR_RGBA2RGB);
      cv.watershed(rgb, markers);
      const watershedForeground = mask.data;
      assigned = Int32Array.from(markers.data32S, (label, i) =>
        label > 1 && watershedForeground[i] ? label - 1 : 0,
      );
    }
    const { cells, labels } = measure(assigned, width, height, {
      ...p,
      left,
      top,
      right,
      bottom,
    });
    const mono = (values) =>
      png(width, height, (data, offset, index) => {
        data[offset] = data[offset + 1] = data[offset + 2] = values[index];
        data[offset + 3] = 255;
      });
    const images = diagnostics
      ? {
          preprocessed: mono(gray.data),
          threshold: mono(mask.data),
          masks: png(width, height, (d, o, i) => {
            const id = labels[i];
            d[o] = (id * 67) % 256;
            d[o + 1] = (id * 113) % 256;
            d[o + 2] = (id * 181) % 256;
            d[o + 3] = 255;
          }),
          boundaries: png(width, height, (d, o, i) => {
            if (
              labels[i] &&
              (labels[i - 1] !== labels[i] ||
                labels[i + 1] !== labels[i] ||
                labels[i - width] !== labels[i] ||
                labels[i + width] !== labels[i])
            ) {
              d[o + 1] = 255;
              d[o + 2] = 160;
              d[o + 3] = 255;
            }
          }),
        }
      : {};
    return {
      engine: BROWSER_ENGINE,
      output_profile: "live-compact",
      width,
      height,
      source_sha256: sourceHash,
      parameters: { ...p, effective_threshold: threshold },
      foreground_components: componentCount,
      seeds,
      foreground_fraction: foreground / labels.length,
      target:
        p.preset === "interiors" ? "candidate interiors" : "candidate objects",
      count: cells.length,
      cells,
      labels_rle: encodeRuns(labels),
      images,
      warnings: [
        "Experimental masks and tentative identities. Review against the original image.",
      ],
      elapsed_processing_s: (performance.now() - started) / 1000,
      ...(diagnostics && {
        label_mask_encoding: "RGB: id = red + 256 × green",
        label_mask_png: png(width, height, (d, o, i) => {
          d[o] = labels[i] & 255;
          d[o + 1] = labels[i] >> 8;
          d[o + 3] = 255;
        }),
      }),
    };
  } finally {
    for (const mat of owned.reverse()) mat.delete();
  }
}
