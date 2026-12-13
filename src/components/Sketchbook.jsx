import React, { useEffect, useRef, useState } from "react";
import { download } from "../browser-io.js";
import { saveLibraryAsset } from "../specimen-library.js";
import {
  PAPER,
  SKETCH_HEIGHT,
  SKETCH_WIDTH,
  STROKE_LIMIT,
  canvasPNG,
  flattenSketch,
  renderSketch,
} from "../sketch.js";

const TOOLS = {
  pencil: { label: "Pencil", width: 3, opacity: 0.8 },
  pen: { label: "Fine pen", width: 2, opacity: 1 },
  marker: { label: "Marker", width: 14, opacity: 0.55 },
  brush: { label: "Brush", width: 22, opacity: 0.85 },
  eraser: { label: "Eraser", width: 20, opacity: 1 },
};
const colors = ["#25251d", "#735a2e", "#52634f", "#397f83", "#a24e38"];

export default function Sketchbook({
  sketch,
  onClose,
  reference,
  compact = false,
}) {
  const canvas = useRef(null);
  const draft = useRef(null);
  const animation = useRef(null);
  const [tool, setTool] = useState("pencil");
  const [color, setColor] = useState(colors[0]);
  const [width, setWidth] = useState(TOOLS.pencil.width);
  const [opacity, setOpacity] = useState(TOOLS.pencil.opacity);
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const { paper, strokes } = sketch.document;
  function paint() {
    if (canvas.current)
      renderSketch(
        canvas.current,
        sketch.read().strokes,
        draft.current?.stroke,
      );
  }
  useEffect(paint, [strokes]);
  useEffect(() => () => cancelAnimationFrame(animation.current), []);
  function point(event) {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(
        0,
        Math.min(
          SKETCH_WIDTH,
          ((event.clientX - box.left) * SKETCH_WIDTH) / box.width,
        ),
      ),
      y: Math.max(
        0,
        Math.min(
          SKETCH_HEIGHT,
          ((event.clientY - box.top) * SKETCH_HEIGHT) / box.height,
        ),
      ),
    };
  }
  function begin(event) {
    if (event.button !== 0 || draft.current) return;
    if (strokes.length >= STROKE_LIMIT) {
      setFeedback("Sketch is full. Save a copy before clearing it.");
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    draft.current = {
      id: event.pointerId,
      stroke: { tool, color, width, opacity, points: [point(event)] },
    };
    paint();
  }
  function move(event) {
    if (draft.current?.id !== event.pointerId) return;
    const points = draft.current.stroke.points;
    if (points.length >= 2000) return;
    points.push(point(event));
    cancelAnimationFrame(animation.current);
    animation.current = requestAnimationFrame(paint);
  }
  function stop(event, commit) {
    if (draft.current?.id !== event.pointerId) return;
    const { stroke } = draft.current;
    draft.current = null;
    cancelAnimationFrame(animation.current);
    if (commit)
      sketch.change((previous) => ({
        ...previous,
        strokes: [...previous.strokes, stroke],
      }));
    else paint();
  }
  async function save(toLibrary) {
    setSaving(true);
    setFeedback("");
    try {
      if (!toLibrary)
        download(
          await canvasPNG(flattenSketch(sketch.document)),
          "peer-sketch.png",
          "image/png",
        );
      else {
        const id = crypto.randomUUID();
        const name = "Sketch · " + new Date().toISOString();
        const payload = JSON.stringify({
          version: 1,
          drawing: sketch.document,
          reference: reference ?? null,
        });
        await saveLibraryAsset({
          id,
          kind: "sketch",
          name,
          blob: new Blob([payload], { type: "application/json" }),
          metadata: { strokes: strokes.length },
        });
        setFeedback("Sketch saved to Library.");
      }
    } catch (error) {
      setFeedback(error.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section
      className={`pilot-sketch ${compact ? "pilot-sketch-docked" : ""}`}
      aria-label="Sketchbook drawing"
    >
      <div className="pilot-panel-title">
        <h2>Sketchbook</h2>
        <p className="fine">Draw a separate illustration. Use Workspace for calibrated measurements.</p>
        {onClose && <button onClick={onClose}>Close Sketchbook</button>}
      </div>
      <div
        className="pilot-drawing-tools"
        role="group"
        aria-label="Drawing instruments"
      >
        {Object.entries(TOOLS).map(([id, value]) => (
          <button
            key={id}
            aria-pressed={tool === id}
            onClick={() => {
              setTool(id);
              setWidth(value.width);
              setOpacity(value.opacity);
            }}
          >
            {value.label}
          </button>
        ))}
      </div>
      <div className="pilot-paper-tools">
        <label>
          Color{" "}
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
        <label>
          Width{" "}
          <input
            type="range"
            min="1"
            max="64"
            value={width}
            onChange={(e) => setWidth(Number(e.target.value))}
          />
        </label>
        <label>
          Opacity{" "}
          <input
            type="range"
            min=".1"
            max="1"
            step=".05"
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
          />
        </label>
        <label>
          Paper{" "}
          <select
            value={paper}
            onChange={(e) => {
              const next = e.target.value;
              sketch.change((previous) => ({ ...previous, paper: next }));
            }}
          >
            {Object.keys(PAPER).map((id) => (
              <option key={id} value={id}>
                {id[0].toUpperCase() + id.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!compact && (
        <div className="pilot-pigments" role="group" aria-label="Pigments">
          {colors.map((value) => (
            <button
              key={value}
              style={{ backgroundColor: value }}
              aria-label={`Pigment ${value}`}
              aria-pressed={color === value}
              onClick={() => setColor(value)}
            />
          ))}
        </div>
      )}
      <canvas
        ref={canvas}
        width={SKETCH_WIDTH}
        height={SKETCH_HEIGHT}
        data-paper={paper}
        className="pilot-canvas"
        tabIndex={0}
        aria-label="Sketch canvas"
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={(event) => stop(event, true)}
        onPointerCancel={(event) => stop(event, false)}
        onLostPointerCapture={(event) => stop(event, false)}
        onKeyDown={(event) => {
          if (
            (event.ctrlKey || event.metaKey) &&
            event.key.toLowerCase() === "z"
          ) {
            event.preventDefault();
            if (event.shiftKey) sketch.redo();
            else sketch.undo();
          }
        }}
      />
      <div className="button-row">
        <button disabled={!sketch.canUndo} onClick={sketch.undo}>
          Undo
        </button>
        <button disabled={!sketch.canRedo} onClick={sketch.redo}>
          Redo
        </button>
        <button
          disabled={!strokes.length}
          onClick={() =>
            sketch.change((previous) => ({ ...previous, strokes: [] }))
          }
        >
          Clear canvas
        </button>
        <button disabled={saving || !strokes.length} onClick={() => save(true)}>
          Save Sketch
        </button>
        <button disabled={saving} onClick={() => save(false)}>
          Export Sketch PNG
        </button>
      </div>
      {feedback && <p role="status">{feedback}</p>}
    </section>
  );
}
