import React, { useEffect, useRef, useState } from "react";
import { download, number } from "../browser-io.js";
import { GROUP_FEATURES } from "../science/grouping.js";
import GroupingWorker from "../science/grouping.worker.js?worker&inline";

export const GROUP_COLORS = [
  [47, 153, 221], [219, 92, 120], [62, 179, 138],
  [173, 126, 220], [240, 135, 45], [169, 183, 61],
];

function Scatter({ result, selected, onSelect }) {
  const canvas = useRef(null), coordinates = useRef([]);
  const [x, y] = result.scaling.filter(({ sd }) => sd > 0).map(({ key }) => key);
  useEffect(() => {
    const context = canvas.current.getContext("2d");
    const { width, height } = canvas.current;
    const left = 62, top = 18, right = width - 20, bottom = height - 30;
    const valuesX = result.assignments.map((item) => item.measurements[x]);
    const valuesY = result.assignments.map((item) => item.measurements[y]);
    const minX = Math.min(...valuesX), maxX = Math.max(...valuesX);
    const minY = Math.min(...valuesY), maxY = Math.max(...valuesY);
    const style = getComputedStyle(canvas.current);
    context.clearRect(0, 0, width, height);
    context.font = "12px system-ui";
    context.fillStyle = context.strokeStyle = style.color;
    context.beginPath();
    context.moveTo(left, top);
    context.lineTo(left, bottom);
    context.lineTo(right, bottom);
    context.stroke();
    context.fillText(number(minY), 3, bottom);
    context.fillText(number(maxY), 3, top + 4);
    context.fillText(number(minX), left, bottom + 18);
    const maxLabel = number(maxX);
    context.fillText(maxLabel, right - context.measureText(maxLabel).width, bottom + 18);
    coordinates.current = result.assignments.map((entry, index) => ({
      id: entry.object_id, group: entry.group,
      px: left + (right - left) * (valuesX[index] - minX) / (maxX - minX),
      py: bottom - (bottom - top) * (valuesY[index] - minY) / (maxY - minY),
    }));
    for (const point of coordinates.current) {
      const marked = point.id === selected;
      context.fillStyle = marked ? "#fbc84a" : `rgb(${GROUP_COLORS[point.group - 1].join(",")})`;
      context.beginPath();
      context.arc(point.px, point.py, marked ? 6 : 3.5, 0, Math.PI * 2);
      context.fill();
      if (marked) context.stroke();
    }
  }, [result, selected, x, y]);
  return <figure>
    <figcaption>Measurement groups</figcaption>
    <canvas ref={canvas} width={440} height={220} role="img" aria-label="Exploratory grouping scatterplot"
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const px = (event.clientX - rect.left) * canvas.current.width / rect.width;
        const py = (event.clientY - rect.top) * canvas.current.height / rect.height;
        let best = null, distance = 10;
        for (const point of coordinates.current) {
          const d = Math.hypot(px - point.px, py - point.py);
          if (d < distance) { best = point.id; distance = d; }
        }
        if (best != null) onSelect(best);
      }} />
    <p>{GROUP_FEATURES[x]} (X) · {GROUP_FEATURES[y]} (Y)</p>
  </figure>;
}

export default function ExploratoryGrouping({ objects, result, onResult, selected,
  onSelect, provenance, colorOverlay, onColorOverlay }) {
  const [features, setFeatures] = useState(["area_px2", "circularity"]);
  const [count, setCount] = useState("2");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const worker = useRef(null);
  useEffect(() => {
    setBusy(false);
    setError("");
    return () => { worker.current?.terminate(); worker.current = null; };
  }, [objects]);
  function run() {
    setBusy(true);
    setError("");
    onResult(null);
    try {
      const instance = new GroupingWorker();
      worker.current = instance;
      const finish = (data) => {
        if (worker.current !== instance) return;
        setBusy(false);
        if (data.error) setError(data.error);
        else onResult(data.result);
        instance.terminate();
        worker.current = null;
      };
      instance.onmessage = ({ data }) => finish(data);
      instance.onerror = () => finish({ error: "The grouping worker stopped." });
      instance.postMessage({ objects, features, count: Number(count) });
    } catch (err) {
      setBusy(false);
      setError(err.message);
      worker.current?.terminate();
      worker.current = null;
    }
  }
  return <details className="scientific-object-panel">
    <summary>Exploratory morphology groups</summary>
    <p>Groups reflect similarity in the selected measurements. Inspect individual outlines before assigning biological meaning.</p>
    <p>Group candidates by measured similarity within this image. Group numbers describe this run’s measurements.</p>
    <fieldset disabled={busy}>
      <legend>Grouping measurements</legend>
      <div className="scientific-fields">{Object.entries(GROUP_FEATURES).map(([key, label]) =>
        <label key={key}><input type="checkbox" checked={features.includes(key)}
          onChange={(event) => {
            onResult(null);
            setFeatures(event.target.checked ? [...features, key] : features.filter((value) => value !== key));
          }} /> {label}</label>)}</div>
      <label>Number of groups<input type="number" min="2" max="6" step="1" value={count}
        onChange={(event) => { setCount(event.target.value); onResult(null); }} /></label>
    </fieldset>
    <button disabled={busy || features.length < 2 || features.length > 6 || objects.length < 2}
      onClick={run}>{busy ? "Computing groups…" : "Compute morphology groups"}</button>
    {error && <p role="alert">{error}</p>}
    {result && <>
      <p>{result.assignments.length} grouped · {result.omitted} omitted because of review status or missing measurements.</p>
      {!result.converged && <p>The fit reached its iteration limit. Review the assignments before using them.</p>}
      <label><input type="checkbox" checked={colorOverlay} onChange={(e) => onColorOverlay(e.target.checked)} /> Color image overlay by group</label>
      <ul className="scientific-group-legend">{result.groups.map((group) => <li key={group.id}>
        <span aria-hidden="true" style={{ backgroundColor: `rgb(${GROUP_COLORS[group.id - 1].join(",")})` }} />
        Group {group.id} · {group.count} objects
      </li>)}</ul>
      <Scatter result={result} selected={selected} onSelect={onSelect} />
      <label>Inspect grouped object<select aria-label="Inspect grouped object"
        value={result.assignments.some(({ object_id }) => object_id === selected) ? selected : ""}
        onChange={(e) => { if (e.target.value) onSelect(Number(e.target.value)); }}>
        <option value="">Select an object</option>
        {result.assignments.map(({ object_id, group }) => <option key={object_id} value={object_id}>Object {object_id} · group {group}</option>)}
      </select></label>
      <button onClick={() => download(JSON.stringify({
        schema: "peer-exploratory-groups", version: 1, source: provenance, ...result,
      }, null, 2), "peer-exploratory-groups.json", "application/json")}>Export groups JSON</button>
    </>}
  </details>;
}
