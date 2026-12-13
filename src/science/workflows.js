import { background, channelImage, equalize, gaussian, median, normalize, quality, sharpen } from "./preprocess.js";
import { components, distanceMap, fillHoles, filterLabels, maskMeasurements, morph, outline, threshold, watershed } from "./segmentation.js";
import { calibratedArea } from "./calibration.js";

export const ENGINE_VERSION = "peer-science-1";
export const IMAGE_LIMIT = 4_000_000;
const SIDE_LIMIT = 4096;

export const COMPONENTS = Object.freeze({
  channels: { version: 1, run: channelImage },
  gaussian: { version: 1, run: gaussian },
  median: { version: 1, run: median },
  background: { version: 1, run: background },
  normalize: { version: 1, run: normalize },
  equalize: { version: 1, run: equalize },
  sharpen: { version: 1, run: sharpen },
  quality: { version: 1, run: quality },
  threshold: { version: 1, run: threshold },
  morphology: { version: 1, run: morph },
  holes: { version: 1, run: fillHoles },
  distance: { version: 1, run: distanceMap },
  watershed: { version: 1, run: watershed },
  components: { version: 1, run: components },
  filter: { version: 1, run: filterLabels },
  outline: { version: 1, run: outline },
  measure: { version: 1, run: (mask, dimensions, { original }) => maskMeasurements(mask, original) },
  "binary-difference": { version: 1, run: (dilated, dimensions, { eroded }) => dilated.map((value, i) => value - eroded[i]) },
});

export const COLLECTIONS = Object.freeze({
  preprocessing: ["channels", "gaussian", "median", "background", "normalize", "equalize", "sharpen", "quality"],
  segmentation: ["threshold"],
  refinement: ["morphology", "holes"],
  separation: ["distance", "watershed"],
  labeling: ["components", "filter", "outline"],
  measurements: ["measure"],
});

const choice = (label, choices) => ({ label, choices, type: "choice" });
const number = (label, min, max, step = 1) => ({ label, min, max, step, type: "number" });

export const SETTINGS = Object.freeze({
  workflow: choice("Preset", { objects: "General candidates", rim: "Experimental boundary band" }),
  channel: choice("Input channel", { gray: "Grayscale", red: "Red", green: "Green", blue: "Blue" }),
  sigma: number("Gaussian σ (px)", 0, 3, 0.1),
  medianRadius: number("Median radius (px)", 0, 2),
  background: choice("Illumination correction", { none: "None", subtract: "Subtract local background", divide: "Divide by local background" }),
  backgroundRadius: number("Background radius (px)", 1, 256),
  contrast: choice("Contrast", { none: "None", normalize: "Stretch min–max", equalize: "Adaptive histogram equalization" }),
  tile: number("Equalization tile size (px)", 16, 256),
  clip: number("Histogram clip factor", 1, 12, 0.5),
  sharpen: number("Sharpening amount", 0, 2, 0.1),
  sharpenSigma: number("Sharpening σ (px)", 0.5, 3, 0.1),
  threshold: choice("Threshold", { otsu: "Otsu", adaptive: "Adaptive mean", manual: "Manual" }),
  value: number("Manual threshold (0–255)", 0, 255),
  polarity: choice("Candidate polarity", { bright: "Bright objects", dark: "Dark objects" }),
  adaptiveRadius: number("Adaptive radius (px)", 1, 128),
  offset: number("Adaptive offset (DN)", 0, 50),
  morphology: choice("Morphology", { none: "None", erode: "Erosion", dilate: "Dilation", open: "Opening", close: "Closing", gradient: "Gradient" }),
  radius: number("Morphology radius (px)", 1, 32),
  fill: { label: "Fill internal holes", type: "boolean" },
  connectivity: choice("Connectivity", { 4: "4 neighbors", 8: "8 neighbors" }),
  separation: choice("Object separation", { none: "Connected components", watershed: "Distance-marker watershed" }),
  coreFraction: number("Marker distance fraction", 0.25, 1, 0.05),
  minArea: number("Minimum candidate area (px²)", 1, IMAGE_LIMIT),
  maxArea: number("Maximum candidate area (px²)", 1, IMAGE_LIMIT),
  excludeEdge: { label: "Exclude frame-edge candidates", type: "boolean" },
  rimRadius: number("Boundary band radius (px)", 1, 32),
});

export const WORKFLOWS = Object.freeze({
  objects: Object.freeze({
    workflow: "objects", channel: "gray", sigma: 0.8, medianRadius: 0,
    background: "none", backgroundRadius: 32, contrast: "none", tile: 64, clip: 3,
    sharpen: 0, sharpenSigma: 1, threshold: "otsu", value: 128, polarity: "bright",
    adaptiveRadius: 12, offset: 4, morphology: "none", radius: 1, fill: false,
    connectivity: 8, separation: "none", coreFraction: 0.7, minArea: 1,
    maxArea: IMAGE_LIMIT, excludeEdge: false, rimRadius: 2,
  }),
  get rim() {
    return Object.freeze({ ...this.objects, workflow: "rim", sigma: 1, excludeEdge: true });
  },
});

export function checkDimensions({ width, height }) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
    width > SIDE_LIMIT || height > SIDE_LIMIT || width * height > IMAGE_LIMIT)
    throw new Error("Scientific workflows accept original rasters up to 4 MP and 4096 px per side.");
}

export function checkSettings(config) {
  for (const [key, setting] of Object.entries(SETTINGS)) {
    const value = config[key];
    if (setting.type === "choice") {
      if (!Object.hasOwn(setting.choices, value) ||
        (key === "connectivity" ? typeof value !== "number" : typeof value !== "string"))
        throw new Error("Invalid " + setting.label.toLowerCase() + ".");
    } else if (setting.type === "boolean") {
      if (typeof value !== "boolean") throw new Error("Invalid " + setting.label.toLowerCase() + ".");
    } else if (!Number.isFinite(value) || value < setting.min || value > setting.max ||
      (setting.step === 1 && !Number.isInteger(value))) {
      throw new Error(setting.label + " must be between " + setting.min + " and " + setting.max + ".");
    }
  }
  if (config.minArea > config.maxArea) throw new Error("Minimum area exceeds maximum area.");
  return Object.fromEntries(Object.keys(SETTINGS).map((key) => [key, config[key]]));
}

export function runWorkflow(image, input, { calibration = null, inspect = () => {}, inspectObjects = () => {} } = {}) {
  const config = checkSettings(input);
  checkDimensions(image);
  const { width, height, rgba } = image;
  if (!(rgba instanceof Uint8ClampedArray) || rgba.length !== width * height * 4)
    throw new Error("Expected an original RGBA raster.");
  const dimensions = { width, height };
  const steps = [];
  const run = (id, input, parameters, name, kind = "gray") => {
    const { version, run } = COMPONENTS[id];
    const result = run(input, dimensions, parameters);
    const recorded = id === "measure" ? { intensity: "original input channel" } :
      id === "binary-difference" ? { inputs: ["Dilated mask", "Eroded mask"] } : parameters;
    steps.push({ id, version, parameters: recorded });
    if (name) inspect(name, result.pixels ?? result, kind);
    return result;
  };
  inspect("Original", rgba, "rgba");
  const original = run("channels", image, { channel: config.channel }, "Input channel");
  const imageQuality = run("quality", original, {});
  let data = original;
  if (config.sigma) data = run("gaussian", data, { sigma: config.sigma }, "Gaussian blur");
  if (config.medianRadius) data = run("median", data, { radius: config.medianRadius }, "Median filter");
  if (config.background !== "none")
    data = run("background", data, { radius: config.backgroundRadius, method: config.background }, "Illumination correction");
  if (config.contrast === "normalize") data = run("normalize", data, {}, "Contrast normalization");
  if (config.contrast === "equalize") data = run("equalize", data, { tile: config.tile, clip: config.clip }, "Adaptive equalization");
  if (config.sharpen) data = run("sharpen", data, { sigma: config.sharpenSigma, amount: config.sharpen }, "Sharpening");
  inspect("Analysis input", data, "gray");
  const segmented = run("threshold", data, {
    method: config.threshold, value: config.value, polarity: config.polarity,
    radius: config.adaptiveRadius, offset: config.offset,
  }, "Threshold mask", "binary");
  let mask = segmented.pixels;
  if (config.morphology !== "none")
    mask = run("morphology", mask, { operation: config.morphology, radius: config.radius }, "Morphology", "binary");
  const { connectivity } = config;
  if (config.fill) mask = run("holes", mask, { connectivity }, "Filled mask", "binary");
  let labels;
  if (config.separation === "watershed") {
    labels = run("watershed", mask, { connectivity, coreFraction: config.coreFraction });
    inspect("Distance to background", labels.distance, "distance");
    inspect("Watershed markers", labels.markers, "labels");
  } else {
    labels = run("components", mask, { connectivity });
  }
  const filtered = run("filter", labels, {
    minArea: config.minArea, maxArea: config.maxArea, excludeEdge: config.excludeEdge,
  }, "Candidate labels", "labels");
  inspectObjects(filtered, original);
  run("outline", filtered.pixels, {}, "Candidate outlines", "binary");
  const objectMask = Uint8Array.from(filtered.pixels, (label) => Number(label > 0));
  inspect("Candidate mask", objectMask, "binary");
  let measurementMask = objectMask;
  if (config.workflow === "rim") {
    const radius = config.rimRadius;
    const dilated = run("morphology", objectMask, { operation: "dilate", radius }, "Dilated mask", "binary");
    const eroded = run("morphology", objectMask, { operation: "erode", radius }, "Eroded mask", "binary");
    measurementMask = run("binary-difference", dilated, { eroded }, "Boundary band", "binary");
  }
  const measurements = run("measure", measurementMask, { original });
  return {
    engine: ENGINE_VERSION, width, height, config, steps, calibration,
    quality: imageQuality, effective_threshold_dn: segmented.boundary,
    candidate_count: filtered.count, area_px2: measurements.area_px2,
    area_um2: calibratedArea(measurements.area_px2, calibration),
    integrated_dn: measurements.integrated_dn, mean_dn: measurements.mean_dn,
    measurement_region: config.workflow === "rim" ? "Union boundary band" : "Candidate mask",
  };
}
