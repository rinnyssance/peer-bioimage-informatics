import { checkDimensions, runWorkflow } from "./workflows.js";
import { imageBytes, sha256 } from "../session.js";
import { measureObjects, OBJECT_LIMIT, OBJECT_METHOD_VERSION } from "./objects.js";
import { applyObjectEdit, EDIT_LIMIT, encodeLabels, replayEdits } from "./object-edits.js";

let inspection;

function objectSnapshot(state) {
  const objects = measureObjects(state.labels, inspection.channel, inspection.dimensions,
    inspection.calibration, state.review);
  const labels = state.labels.slice();
  return { objects, labels };
}

function messageWithObjects(message, state, transfer = []) {
  const result = objectSnapshot(state);
  self.postMessage({ ...message, details: { ...result, editCount: inspection.edits.length } },
    [...transfer, result.labels.buffer]);
}

function preview(name, data, kind, width, height) {
  const scale = Math.min(1, 512 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  const rgba = new Uint8ClampedArray(w * h * 4);
  let maximum = 0;
  if (kind === "distance")
    for (const value of data) maximum = Math.max(maximum, value);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const source = Math.floor((y + 0.5) * height / h) * width + Math.floor((x + 0.5) * width / w);
      const destination = (y * w + x) * 4;
      const value = data[source];
      if (kind === "rgba") {
        for (let c = 0; c < 4; c++) rgba[destination + c] = data[source * 4 + c];
        continue;
      }
      if (kind === "labels" && value) {
        rgba[destination] = 55 + (value * 67) % 201;
        rgba[destination + 1] = 55 + (value * 113) % 201;
        rgba[destination + 2] = 55 + (value * 181) % 201;
      } else {
        const gray = kind === "binary" ? value * 255 :
          kind === "distance" && maximum ? 255 * value / maximum : value;
        rgba[destination] = rgba[destination + 1] = rgba[destination + 2] = gray;
      }
      rgba[destination + 3] = 255;
    }
  }
  return { name, width: w, height: h, rgba };
}

async function execute({ image, config, calibration }) {
  try {
    checkDimensions(image.raster);
    const bytes = imageBytes(image.src);
    if (await sha256(bytes) !== image.encoded_sha256)
      throw new Error("Image bytes differ from the Workspace source.");
    const bitmap = await createImageBitmap(new Blob([bytes], { type: image.src.slice(5, image.src.indexOf(";")) }));
    let raster;
    try {
      const { width, height } = bitmap;
      if (width !== image.raster.width || height !== image.raster.height)
        throw new Error("Worker image dimensions differ from the Workspace raster.");
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("The browser could not allocate an analysis canvas.");
      context.drawImage(bitmap, 0, 0);
      raster = context.getImageData(0, 0, width, height);
    } finally {
      bitmap.close();
    }
    const checksum = await sha256(raster.data);
    if (checksum !== image.raster.sha256)
      throw new Error("Worker-decoded pixels differ from the verified Workspace raster.");
    if (calibration && (calibration.image_id !== image.id || calibration.raster_sha256 !== checksum))
      throw new Error("Calibration belongs to a different acquisition.");
    const { width, height } = raster;
    const views = [];
    let automatic, channel;
    const report = runWorkflow({ width, height, rgba: raster.data }, config, {
      calibration,
      inspectObjects: (filtered, original) => {
        if (filtered.count <= OBJECT_LIMIT) {
          automatic = filtered;
          channel = original;
        }
      },
      inspect: (name, data, kind) => views.push(preview(name, data, kind, width, height)),
    });
    const transfer = views.map((view) => view.rgba.buffer);
    if (automatic) {
      const dimensions = { width, height };
      inspection = {
        automatic, channel, dimensions, calibration, connectivity: config.connectivity, edits: [],
        state: replayEdits(automatic.pixels, automatic.count, [], dimensions, config.connectivity),
      };
      messageWithObjects({ type: "result", report, views }, inspection.state, transfer);
    } else {
      self.postMessage({ type: "result", report, views, detailLimit: OBJECT_LIMIT }, transfer);
    }
  } catch (error) {
    self.postMessage({ type: "result", error: error.message });
  }
}

self.onmessage = ({ data }) => {
  if (data.type === "run") {
    inspection = null;
    void execute(data);
    return;
  }
  try {
    if (!inspection) throw new Error("Wait for the current image analysis to finish.");
    const { automatic, state, edits, dimensions, connectivity } = inspection;
    if (data.type === "export-labels") {
      self.postMessage({
        type: "label-export", object_measurement_method: OBJECT_METHOD_VERSION, width: dimensions.width, height: dimensions.height,
        encoding: "base64, uint32 little-endian, row-major, 0 = background",
        automatic: encodeLabels(automatic.pixels), corrected: encodeLabels(state.labels), edits,
      });
      return;
    }
    let next, journal;
    if (data.type === "edit") {
      if (edits.length >= EDIT_LIMIT) throw new Error("Export and start a new run to make more corrections.");
      next = applyObjectEdit(state, data.edit, dimensions, connectivity);
      journal = [...edits, data.edit];
    } else if (data.type === "undo") {
      if (!edits.length) throw new Error("There are no corrections to undo.");
      journal = edits.slice(0, -1);
      next = replayEdits(automatic.pixels, automatic.count, journal, dimensions, connectivity);
    } else throw new Error("Unsupported object analysis request.");
    const result = objectSnapshot(next);
    inspection = { ...inspection, state: next, edits: journal };
    self.postMessage({ type: "objects", details: { ...result, editCount: journal.length } },
      [result.labels.buffer]);
  } catch (error) {
    self.postMessage({ type: "object-error", error: error.message });
  }
};
