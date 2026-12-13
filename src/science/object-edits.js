import { components } from "./segmentation.js";
import { OBJECT_LIMIT } from "./objects.js";

export const EDIT_LIMIT = 100;
export const REVIEW_REASONS = {
  candidate: "Candidate", debris: "Possible debris", merged: "Possibly merged",
  fragmented: "Possibly fragmented", review: "Needs manual review",
};

function checkPoints(points, { width, height }, min) {
  if (!Array.isArray(points) || points.length < min || points.length > 64 ||
    points.some((p) => !Array.isArray(p) || p.length !== 2 ||
      !Number.isFinite(p[0]) || !Number.isFinite(p[1]) ||
      p[0] < 0 || p[0] > width || p[1] < 0 || p[1] > height))
    throw new Error("Choose valid image points for the annotation.");
}

function drawPolygon(labels, dimensions, points, id) {
  const { width, height } = dimensions;
  checkPoints(points, dimensions, 3);
  const left = Math.max(0, Math.floor(Math.min(...points.map(([x]) => x))));
  const right = Math.min(width, Math.ceil(Math.max(...points.map(([x]) => x))));
  const top = Math.max(0, Math.floor(Math.min(...points.map(([, y]) => y))));
  const bottom = Math.min(height, Math.ceil(Math.max(...points.map(([, y]) => y))));
  const spans = [];
  for (let y = top; y < bottom; y++) {
    const cy = y + 0.5;
    const crossings = [];
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length];
      if ((y1 > cy) !== (y2 > cy)) crossings.push(x1 + (cy - y1) * (x2 - x1) / (y2 - y1));
    }
    crossings.sort((a, b) => a - b);
    for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
      const begin = Math.max(left, Math.ceil(crossings[pair] - 0.5));
      const end = Math.min(right, Math.ceil(crossings[pair + 1] - 0.5));
      const start = y * width + begin, finish = y * width + end;
      for (let index = start; index < finish; index++)
        if (labels[index] && labels[index] !== id)
          throw new Error("The boundary overlaps another object. Adjust the points or merge objects first.");
      if (finish > start) spans.push([start, finish]);
    }
  }
  if (!spans.length) throw new Error("The boundary encloses no pixel centers.");
  for (const [start, end] of spans) labels.fill(id, start, end);
}

export const REFERENCE_LIMIT = 200;

export function referenceMap(annotation, dimensions) {
  if (!Array.isArray(annotation?.edits) || annotation.edits.length > REFERENCE_LIMIT)
    throw new Error("Invalid reference annotation journal.");
  const labels = new Uint32Array(dimensions.width * dimensions.height);
  for (const [index, edit] of annotation.edits.entries()) {
    if (edit?.type !== "add") throw new Error("Only reference polygons can be imported.");
    drawPolygon(labels, dimensions, edit.points, index + 1);
  }
  return labels;
}

function splitObject(labels, { width, height }, points, id, nextId, connectivity) {
  checkPoints(points, { width, height }, 2);
  if (points.length !== 2) throw new Error("A split needs exactly two points.");
  const [[ax, ay], [bx, by]] = points;
  const dx = bx - ax, dy = by - ay;
  if (!dx && !dy) throw new Error("The two split points must differ.");
  const first = new Uint8Array(labels.length), second = new Uint8Array(labels.length);
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] !== id) continue;
    const side = dx * (Math.floor(i / width) + 0.5 - ay) - dy * (i % width + 0.5 - ax);
    if (side < 0) {
      second[i] = 1;
      labels[i] = nextId;
    } else first[i] = 1;
  }
  const dimensions = { width, height };
  if (components(first, dimensions, { connectivity }).count !== 1 ||
    components(second, dimensions, { connectivity }).count !== 1)
    throw new Error("The line must divide the object into exactly two connected parts.");
}

export function applyObjectEdit(state, edit, dimensions, connectivity) {
  const review = new Map(state.review);
  const labels = state.labels;
  const { type, id, other, points } = edit;
  if (type !== "add" && (!Number.isInteger(id) || id <= 0 || !labels.includes(id)))
    throw new Error("Choose a current object first.");
  if (["uncertain", "exclude", "disposition"].includes(type)) {
    const key = type === "exclude" ? "excluded" : type;
    const flags = review.get(id) ?? { uncertain: false, excluded: false, disposition: "candidate" };
    if (type === "disposition" && !Object.hasOwn(REVIEW_REASONS, edit.value))
      throw new Error("Choose a supported review label.");
    review.set(id, { ...flags, [key]: type === "disposition" ? edit.value : !flags[key] });
    return { ...state, review };
  }

  const edited = labels.slice();
  let nextId = state.nextId;
  switch (type) {
    case "delete":
      for (let i = 0; i < edited.length; i++) if (edited[i] === id) edited[i] = 0;
      review.delete(id);
      break;
    case "merge": {
      if (!Number.isInteger(other) || other <= 0 || id === other || !labels.includes(other))
        throw new Error("Choose two different current objects to merge.");
      for (let i = 0; i < edited.length; i++) if (edited[i] === other) edited[i] = id;
      const keep = review.get(id), remove = review.get(other);
      review.set(id, { uncertain: Boolean(keep?.uncertain || remove?.uncertain),
        excluded: Boolean(keep?.excluded || remove?.excluded), disposition: "review" });
      review.delete(other);
      break;
    }
    case "split":
      splitObject(edited, dimensions, points, id, nextId, connectivity);
      if (review.has(id)) review.set(nextId, review.get(id));
      nextId++;
      break;
    case "redraw":
      for (let i = 0; i < edited.length; i++) if (edited[i] === id) edited[i] = 0;
      drawPolygon(edited, dimensions, points, id);
      break;
    case "add":
      drawPolygon(edited, dimensions, points, nextId++);
      break;
    default:
      throw new Error("Unknown object correction.");
  }
  if (type === "add" || type === "split") {
    const ids = new Set(edited);
    ids.delete(0);
    if (ids.size > OBJECT_LIMIT) throw new Error("The detailed object limit has been reached.");
  }
  return { labels: edited, review, nextId };
}

export function replayEdits(automatic, count, edits, dimensions, connectivity) {
  if (edits.length > EDIT_LIMIT) throw new Error("Export and start a new run to make more corrections.");
  let state = { labels: automatic, review: new Map(), nextId: count + 1 };
  for (const edit of edits) state = applyObjectEdit(state, edit, dimensions, connectivity);
  return state;
}

export function encodeLabels(labels) {
  const bytes = new Uint8Array(labels.length * 4);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < labels.length; i++) view.setUint32(i * 4, labels[i], true);
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 24_576)
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24_576))));
  return chunks.join("");
}
