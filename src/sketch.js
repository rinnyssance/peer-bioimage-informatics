import { useRef, useState } from "react";

export const PAPER = {
  ivory: "#F2EBDD",
  white: "#ffffff",
  grid: "#F2EBDD",
  transparent: null,
};
export const SKETCH_WIDTH = 800;
export const SKETCH_HEIGHT = 600;
export const STROKE_LIMIT = 1000;
const blank = { paper: "ivory", strokes: [] };

export function useSketch() {
  const [history, setHistory] = useState({
    past: [],
    current: blank,
    future: [],
  });
  const current = useRef(history.current);
  current.current = history.current;
  function change(update) {
    setHistory((state) => {
      const next =
        typeof update === "function" ? update(state.current) : update;
      return next === state.current
        ? state
        : {
            past: [...state.past.slice(-29), state.current],
            current: next,
            future: [],
          };
    });
  }
  function undo() {
    setHistory((h) =>
      h.past.length
        ? {
            past: h.past.slice(0, -1),
            current: h.past.at(-1),
            future: [h.current, ...h.future],
          }
        : h,
    );
  }
  function redo() {
    setHistory((h) =>
      h.future.length
        ? {
            past: [...h.past, h.current],
            current: h.future[0],
            future: h.future.slice(1),
          }
        : h,
    );
  }
  return {
    document: history.current,
    canUndo: Boolean(history.past.length),
    canRedo: Boolean(history.future.length),
    undo,
    redo,
    change,
    read: () => current.current,
    replace: (document) =>
      setHistory({ current: document, past: [], future: [] }),
  };
}

export function readSketch(payload) {
  const { version, drawing, reference } = JSON.parse(payload);
  if (
    version !== 1 ||
    !drawing ||
    !Object.hasOwn(PAPER, drawing.paper) ||
    !Array.isArray(drawing.strokes) ||
    drawing.strokes.length > STROKE_LIMIT ||
    drawing.strokes.some(
      (stroke) =>
        !stroke ||
        !["pencil", "pen", "marker", "brush", "eraser"].includes(stroke.tool) ||
        !/^#[\da-f]{6}$/i.test(stroke.color) ||
        !Number.isFinite(stroke.width) ||
        stroke.width < 1 ||
        stroke.width > 64 ||
        !Number.isFinite(stroke.opacity) ||
        stroke.opacity < 0.1 ||
        stroke.opacity > 1 ||
        !Array.isArray(stroke.points) ||
        stroke.points.length < 1 ||
        stroke.points.length > 2000 ||
        stroke.points.some(
          (p) =>
            !p ||
            !Number.isFinite(p.x) ||
            !Number.isFinite(p.y) ||
            p.x < 0 ||
            p.x > SKETCH_WIDTH ||
            p.y < 0 ||
            p.y > SKETCH_HEIGHT,
        ),
    )
  ) {
    throw new Error("This Sketchbook file could not be opened.");
  }
  return { drawing, reference };
}

export function drawStroke(context, stroke) {
  const [first, ...rest] = stroke.points;
  if (!first) return;
  context.globalCompositeOperation =
    stroke.tool === "eraser" ? "destination-out" : "source-over";
  context.globalAlpha = stroke.tool === "eraser" ? 1 : stroke.opacity;
  context.strokeStyle = context.fillStyle = stroke.color;
  context.lineWidth = stroke.width;
  context.lineCap = context.lineJoin = "round";
  context.beginPath();
  if (!rest.length) {
    context.arc(first.x, first.y, stroke.width / 2, 0, Math.PI * 2);
    context.fill();
  } else {
    context.moveTo(first.x, first.y);
    for (const { x, y } of rest) context.lineTo(x, y);
    context.stroke();
  }
}

export function renderSketch(canvas, strokes, draft) {
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, SKETCH_WIDTH, SKETCH_HEIGHT);
  context.save();
  for (const stroke of strokes) drawStroke(context, stroke);
  if (draft) drawStroke(context, draft);
  context.restore();
}

export function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function flattenSketch(document) {
  const drawing = makeCanvas(SKETCH_WIDTH, SKETCH_HEIGHT);
  renderSketch(drawing, document.strokes);
  if (!PAPER[document.paper]) return drawing;
  const result = makeCanvas(SKETCH_WIDTH, SKETCH_HEIGHT);
  const context = result.getContext("2d");
  context.fillStyle = PAPER[document.paper];
  context.fillRect(0, 0, result.width, result.height);
  if (document.paper === "grid") {
    context.strokeStyle = "#c7bca9";
    context.beginPath();
    for (let x = 24; x < result.width; x += 24) {
      context.moveTo(x + 0.5, 0);
      context.lineTo(x + 0.5, result.height);
    }
    for (let y = 24; y < result.height; y += 24) {
      context.moveTo(0, y + 0.5);
      context.lineTo(result.width, y + 0.5);
    }
    context.stroke();
  }
  context.drawImage(drawing, 0, 0);
  return result;
}

export function canvasPNG(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("PNG export failed.")),
      "image/png",
    );
  });
}
