import React, { useEffect, useMemo, useRef, useState } from "react";
import { ObjectCanvas } from "./ScientificObjects.jsx";
import { referenceMap, REFERENCE_LIMIT } from "../science/object-edits.js";
import { NOTEBOOK_FIELDS } from "../science/validation.js";
import { number } from "../browser-io.js";


function ReferenceEditor({ image, annotation, onChange }) {
  const dimensions = image.raster;
  const [points, setPoints] = useState([]);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState([dimensions.width / 2, dimensions.height / 2]);
  const labels = useMemo(() => referenceMap(annotation, dimensions), [annotation.edits, dimensions]);
  function add() {
    const edit = { type: "add", points };
    try {
      referenceMap({ edits: [...annotation.edits, edit] }, dimensions);
      onChange({ edits: [...annotation.edits, edit], complete: false });
      setPoints([]);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <>
      <p>Draw a polygon around each reference object using the original image. Confirm the field only after annotating every target object.</p>
      <div className="scientific-fields">
        <label>Reference zoom<select value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
          {[1, 2, 4, 8, 16].map((value) => <option key={value} value={value}>{value}×</option>)}
        </select></label>
        {zoom > 1 && <>
          <label>Reference horizontal pan<input type="range" min="0" max={dimensions.width} value={center[0]}
            onChange={(e) => setCenter([Number(e.target.value), center[1]])} /></label>
          <label>Reference vertical pan<input type="range" min="0" max={dimensions.height} value={center[1]}
            onChange={(e) => setCenter([center[0], Number(e.target.value)])} /></label>
        </>}
      </div>
      <ObjectCanvas source={image.src} {...dimensions} labels={labels} center={center} zoom={zoom}
        selected={0} points={points} label="Reference annotation image"
        onPoint={(point) => { if (points.length < 64) setPoints([...points, point]); }} />
      <div className="scientific-commands">
        <button onClick={add} disabled={points.length < 3 || annotation.edits.length >= REFERENCE_LIMIT}>Add reference polygon</button>
        <button onClick={() => setPoints(points.slice(0, -1))} disabled={!points.length}>Remove reference vertex</button>
        <button onClick={() => onChange({ edits: annotation.edits.slice(0, -1), complete: false })}
          disabled={!annotation.edits.length}>Undo reference polygon</button>
      </div>
      {error && <p role="alert">{error}</p>}
      <p>{annotation.edits.length} reference objects</p>
      <label><input type="checkbox" checked={annotation.complete} disabled={points.length > 0}
        onChange={(e) => onChange({ ...annotation, complete: e.target.checked })} /> Field annotation is complete</label>
    </>
  );
}

function ValidationPreview({ view }) {
  const canvas = useRef(null);
  useEffect(() => {
    canvas.current?.getContext("2d").putImageData(new ImageData(view.rgba, view.width, view.height), 0, 0);
  }, [view]);
  return <figure><figcaption>{view.name}</figcaption>
    <canvas ref={canvas} width={view.width} height={view.height} role="img" aria-label={view.name} /></figure>;
}

export default function ScientificValidation({ image, annotation, onAnnotation, cases, canValidate, busy, onValidate, onExport }) {
  const [open, setOpen] = useState(false);
  const [threshold, setThreshold] = useState("0.5");
  const [chosen, setChosen] = useState(-1);
  const selected = cases[chosen] ?? cases.at(-1);
  const score = selected?.metrics;
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)} className="scientific-object-panel">
      <summary>Validation workspace</summary>
      <p>Annotate independent references before scoring. Agreement describes this field and reference only.</p>
      <p>Intersection over union (IoU) divides overlapping area by combined area. A higher minimum requires closer matches. Precision measures the share of predictions matched, and recall measures the share of references found.</p>
      {open && <ReferenceEditor image={image} annotation={annotation} onChange={onAnnotation} />}
      <div className="scientific-commands">
        <label>Minimum matching IoU<input type="number" min="0.1" max="1" step="0.05"
          value={threshold} onChange={(e) => setThreshold(e.target.value)} /></label>
        <button disabled={!annotation.complete || !canValidate || busy || !(Number(threshold) >= 0.1 && Number(threshold) <= 1)}
          onClick={() => { setChosen(-1); onValidate(Number(threshold)); }}>Validate automatic segmentation</button>
        <button disabled={!cases.length} onClick={onExport}>Export validation CSV</button>
      </div>
      {score && <>
        {cases.length > 1 && <div className="scientific-object-table" role="region" aria-label="Compare validation runs">
          <table><thead><tr><th>Run</th><th>Threshold</th><th>Separation</th><th>Matching IoU</th>
            <th>Precision</th><th>Recall</th><th>F1</th><th>Pixel IoU</th></tr></thead>
            <tbody>{cases.map(({ config, metrics }, i) => <tr key={i}>
              <th scope="row">{i + 1}</th><td>{config.threshold}</td><td>{config.separation}</td>
              <td>{number(metrics.threshold)}</td><td>{number(metrics.precision)}</td><td>{number(metrics.recall)}</td>
              <td>{number(metrics.f1)}</td><td>{number(metrics.pixel_iou)}</td>
            </tr>)}</tbody>
          </table>
        </div>}
        {cases.length > 1 && <label>Compared settings<select value={cases.indexOf(selected)} onChange={(e) => setChosen(Number(e.target.value))}>
          {cases.map((entry, i) => <option key={i} value={i}>Run {i + 1} · {entry.config.threshold} · {entry.config.separation} · IoU ≥ {entry.metrics.threshold}</option>)}
        </select></label>}
        <dl className="scientific-fields">{Object.entries({
          "True positives": score.tp, "False positives": score.fp, "False negatives": score.fn,
          "Precision": score.precision, "Recall": score.recall, "F1": score.f1,
          "Absolute count error": score.absolute_count_error, "Relative count error": score.relative_count_error,
          "Pixel IoU": score.pixel_iou, "Pixel Dice": score.pixel_dice,
        }).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{number(value)}</dd></div>)}</dl>
        {selected.views?.length > 0 && <div className="scientific-comparison scientific-validation-views">
          {selected.views.map((view) => <ValidationPreview key={view.name} view={view} />)}
        </div>}
      </>}
    </details>
  );
}

export function ResearchNotebook({ values, onChange }) {
  return <details className="scientific-object-panel">
    <summary>Research notebook</summary>
    <p>Researcher-entered notes are saved with this image and the scientific session.</p>
    <div className="scientific-fields">{NOTEBOOK_FIELDS.map((key) =>
      <label key={key}>{key}<textarea maxLength={8000} value={values[key] ?? ""}
        onChange={(e) => onChange({ ...values, [key]: e.target.value })} /></label>)}</div>
  </details>;
}
