import React, { useEffect, useMemo, useRef, useState } from "react";
import { csv } from "../core.js";
import { REVIEW_REASONS } from "../science/object-edits.js";
import { OBJECT_METHOD_VERSION } from "../science/objects.js";
import { download, number } from "../browser-io.js";
import ObjectStatistics, { useObjectStatistics } from "./ObjectStatistics.jsx";
import ExploratoryGrouping, { GROUP_COLORS } from "./ExploratoryGrouping.jsx";

const PAGE_SIZE = 25;
const positionModes = { select: "Select object", add: "Add polygon", redraw: "Redraw polygon", split: "Split with line" };
const objectName = (id) => "Object " + String(id).padStart(3, "0");

export function ObjectCanvas({ source, width, height, labels, selected, center, zoom, points, onPoint, label = "Interactive object overlay", groupColors }) {
  const canvas = useRef(null);
  const [bitmap, setBitmap] = useState(null);
  const zoomWidth = width / zoom, zoomHeight = height / zoom;
  const left = Math.max(0, Math.min(width - zoomWidth, center[0] - zoomWidth / 2));
  const top = Math.max(0, Math.min(height - zoomHeight, center[1] - zoomHeight / 2));
  const drawScale = Math.min(1, 640 / Math.max(zoomWidth, zoomHeight));
  const drawWidth = Math.max(1, Math.round(zoomWidth * drawScale));
  const drawHeight = Math.max(1, Math.round(zoomHeight * drawScale));
  useEffect(() => {
    const image = new Image();
    image.onload = () => setBitmap(image);
    image.src = source;
    return () => { image.onload = null; };
  }, [source]);
  useEffect(() => {
    if (!bitmap) return;
    const ctx = canvas.current.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, drawWidth, drawHeight);
    ctx.drawImage(bitmap, left, top, zoomWidth, zoomHeight, 0, 0, drawWidth, drawHeight);
    const overlay = ctx.getImageData(0, 0, drawWidth, drawHeight);
    for (let y = 0; y < drawHeight; y++) {
      const iy = Math.min(height - 1, Math.floor(top + (y + 0.5) * zoomHeight / drawHeight));
      for (let x = 0; x < drawWidth; x++) {
        const ix = Math.min(width - 1, Math.floor(left + (x + 0.5) * zoomWidth / drawWidth));
        const id = labels[iy * width + ix];
        if (!id) continue;
        const offset = (y * drawWidth + x) * 4;
        const color = id === selected ? [255, 207, 65] : groupColors ? (groupColors.get(id) ?? [115, 115, 115]) :
          [50 + id * 67 % 206, 50 + id * 113 % 206, 50 + id * 181 % 206];
        const opacity = id === selected ? 0.75 : 0.32;
        for (let c = 0; c < 3; c++) overlay.data[offset + c] = overlay.data[offset + c] * (1 - opacity) + color[c] * opacity;
        overlay.data[offset + 3] = 255;
      }
    }
    ctx.putImageData(overlay, 0, 0);
    if (points.length) {
      ctx.strokeStyle = "#ffcf41";
      ctx.fillStyle = "#ffcf41";
      ctx.lineWidth = 2;
      ctx.beginPath();
      const coords = points.map(([x, y]) => [(x - left) * drawWidth / zoomWidth, (y - top) * drawHeight / zoomHeight]);
      for (const [x, y] of coords) ctx.lineTo(x, y);
      ctx.stroke();
      for (const [x, y] of coords) ctx.fillRect(x - 2, y - 2, 5, 5);
    }
  }, [bitmap, width, height, labels, selected, top, left, zoomWidth, zoomHeight, drawWidth, drawHeight, points, groupColors]);
  return (
    <canvas ref={canvas} width={drawWidth} height={drawHeight} role="img" aria-label={label}
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x = Math.max(0, Math.min(width - Number.EPSILON * width, left + (event.clientX - rect.left) * zoomWidth / rect.width));
        const y = Math.max(0, Math.min(height - Number.EPSILON * height, top + (event.clientY - rect.top) * zoomHeight / rect.height));
        onPoint([x, y], labels[Math.floor(y) * width + Math.floor(x)]);
      }} />
  );
}

export default function ScientificObjects({ image, details, busy, error, send, timestamp, calibration, config }) {
  const { objects, labels, editCount } = details;
  const { width, height } = image.raster;
  const [selected, setSelected] = useState(0);
  const [page, setPage] = useState(0);
  const [mode, setMode] = useState("select");
  const [points, setPoints] = useState([]);
  const [merge, setMerge] = useState(false);
  const [other, setOther] = useState("");
  const [center, setCenter] = useState([width / 2, height / 2]);
  const [zoom, setZoom] = useState(1);
  const stats = useObjectStatistics(objects);
  const [groups, setGroups] = useState(null);
  const [colorOverlay, setColorOverlay] = useState(false);
  const grouped = groups?.objects === objects ? groups.result : null;
  const groupColors = useMemo(() => colorOverlay && grouped ? new Map(grouped.assignments.map(({ object_id, group }) =>
    [object_id, GROUP_COLORS[group - 1]])) : null, [colorOverlay, grouped]);
  useEffect(() => {
    setMode("select");
    setPoints([]);
    setMerge(false);
    setOther("");
  }, [editCount]);
  const actualPage = Math.min(page, Math.max(0, Math.ceil(objects.length / PAGE_SIZE) - 1));
  const active = objects.find((row) => row.id === selected);
  const included = useMemo(() => new Set(stats.result?.included.map((row) => row.id)), [stats.result]);
  const displayed = objects.slice(actualPage * PAGE_SIZE, (actualPage + 1) * PAGE_SIZE);
  function select(id, recenter) {
    const index = objects.findIndex((row) => row.id === id);
    setSelected(id);
    setMerge(false);
    setOther("");
    if (index >= 0) {
      setPage(Math.floor(index / PAGE_SIZE));
      if (recenter) setCenter([objects[index].centroid_x_px, objects[index].centroid_y_px]);
    }
  }
  function switchMode(next) {
    setMode(next);
    setPoints([]);
    setMerge(false);
    setOther("");
  }
  function edit(type, extras = {}) {
    send({ type: "edit", edit: { type, id: selected, ...extras } });
  }
  function exportMeasurements() {
    const rows = objects.map((row) => ({
      ...row, object_measurement_method: OBJECT_METHOD_VERSION, run_processed_at: timestamp,
      calibration_x_um_per_px: calibration?.x_um_per_px, calibration_y_um_per_px: calibration?.y_um_per_px,
      bbox: JSON.stringify(row.bbox), source_image_id: image.id, source_raster_sha256: image.raster.sha256,
      statistical_sample: stats.result ? included.has(row.id) : null,
      mad_outlier_for_feature: stats.result ? stats.result.outliers.has(row.id) : null,
      outlier_feature: stats.feature, filter_rules: JSON.stringify(stats.rules),
    }));
    const fields = ["id", ...new Set(rows.flatMap((row) => Object.keys(row).filter((key) => key !== "id")))];
    download(csv(rows, fields), "peer-object-measurements.csv");
  }
  const required = mode === "split" ? 2 : 3;
  return (
    <section className="scientific-object-review" aria-label="Object measurements and corrections">
      <h3>Object measurements</h3>
      <p>{objects.length} current {objects.length === 1 ? "object" : "objects"}</p>
      <div className="scientific-fields">
        <label>Annotation tool<select value={mode} disabled={busy} onChange={(e) => switchMode(e.target.value)}>
          {Object.entries(positionModes).map(([value, label]) => (
            <option key={value} value={value} disabled={!active && ["redraw", "split"].includes(value)}>{label}</option>
          ))}
        </select></label>
        <label>Overlay zoom<select value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
          {[1, 2, 4, 8, 16].map((value) => <option key={value} value={value}>{value}×</option>)}
        </select></label>
        {zoom > 1 && <>
          <label>Horizontal pan<input type="range" min="0" max={width} value={center[0]}
            onChange={(e) => setCenter([Number(e.target.value), center[1]])} /></label>
          <label>Vertical pan<input type="range" min="0" max={height} value={center[1]}
            onChange={(e) => setCenter([center[0], Number(e.target.value)])} /></label>
        </>}
      </div>
      {mode !== "select" && <p>{mode === "split" ? "Choose two points to define a straight split through the object." :
        "Choose at least three boundary vertices in order, then apply the polygon."}</p>}
      <ObjectCanvas source={image.src} width={width} height={height} labels={labels} selected={selected}
        center={center} zoom={zoom} points={points} groupColors={groupColors} onPoint={(point, id) => {
          if (busy) return;
          if (mode === "select") select(id, false);
          else if (points.length < (mode === "split" ? 2 : 64)) setPoints([...points, point]);
        }} />
      {mode !== "select" && <div className="scientific-commands">
        <button disabled={busy || points.length < required || (mode !== "add" && !active)}
          onClick={() => edit(mode, { points })}>Apply {positionModes[mode].toLowerCase()}</button>
        <button disabled={!points.length} onClick={() => setPoints(points.slice(0, -1))}>Remove last point</button>
        <button onClick={() => switchMode("select")}>Cancel annotation</button>
      </div>}
      <p aria-live="polite">{busy ? "Updating object analysis…" : error || (active ? objectName(active.id) + " selected" : "Select a region in the image or in the table.")}</p>
      {active && mode === "select" && <div className="scientific-commands">
        <button disabled={busy} onClick={() => edit("uncertain")}>{active.uncertain ? "Clear uncertainty flag" : "Mark uncertain"}</button>
        <button disabled={busy} onClick={() => edit("exclude")}>{active.excluded ? "Include in statistics" : "Exclude from statistics"}</button>
        <label>Review label<select value={active.disposition} disabled={busy}
          onChange={(e) => edit("disposition", { value: e.target.value })}>
          {Object.entries(REVIEW_REASONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button disabled={busy} onClick={() => edit("delete")}>Delete detection</button>
        <button disabled={busy || objects.length < 2} onClick={() => setMerge(!merge)}>Merge with another object</button>
        {merge && <>
          <label>Merge target<select value={other} onChange={(e) => setOther(e.target.value)}>
            <option value="">Choose object</option>
            {objects.filter((row) => row.id !== active.id).map((row) =>
              <option key={row.id} value={row.id}>{objectName(row.id)}</option>)}
          </select></label>
          <button disabled={busy || !other} onClick={() => edit("merge", { other: Number(other) })}>Apply merge</button>
        </>}
      </div>}
      <div className="scientific-commands">
        <button disabled={busy || !editCount} onClick={() => send({ type: "undo" })}>Undo last correction</button>
        <button disabled={busy || !objects.length} onClick={exportMeasurements}>Export object CSV</button>
        <button disabled={busy} onClick={() => send({ type: "export-labels" })}>Export original and corrected labels</button>
      </div>
      <div className="scientific-object-table" tabIndex={0} role="region" aria-label="Object measurement table">
        <table>
          <thead><tr><th scope="col">Object</th><th scope="col">Area (px²)</th><th scope="col">Area (µm²)</th>
            <th scope="col">Circularity</th><th scope="col">Mean (DN)</th><th scope="col">Review</th></tr></thead>
          <tbody>{displayed.map((row) => (
            <tr key={row.id} data-selected={row.id === selected}>
              <th scope="row"><button aria-pressed={row.id === selected} onClick={() => select(row.id, true)}>{objectName(row.id)}</button></th>
              <td>{number(row.area_px2)}</td><td>{number(row.area_um2)}</td><td>{number(row.circularity)}</td>
              <td>{number(row.mean_dn)}</td><td>{[
                row.excluded && "Excluded", row.uncertain && "Uncertain", row.edge_truncated && "Frame edge",
                row.disposition !== "candidate" && REVIEW_REASONS[row.disposition],
                stats.result?.outliers.has(row.id) && "MAD flag",
                stats.result && !row.excluded && !included.has(row.id) && "Filtered",
              ].filter(Boolean).join(", ") || "Candidate"}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {objects.length > PAGE_SIZE && <div className="scientific-commands">
        <button disabled={!actualPage} onClick={() => setPage(actualPage - 1)}>Previous objects</button>
        <span>Page {actualPage + 1} of {Math.ceil(objects.length / PAGE_SIZE)}</span>
        <button disabled={(actualPage + 1) * PAGE_SIZE >= objects.length} onClick={() => setPage(actualPage + 1)}>Next objects</button>
      </div>}
      {active && <details>
        <summary>{objectName(active.id)} feature values</summary>
        <dl className="scientific-fields">{Object.entries(active).filter(([key]) => key !== "id").map(([key, value]) =>
          <div key={key}><dt>{key.replaceAll("_", " ")}</dt><dd>{Array.isArray(value) ? value.join(", ") :
            typeof value === "boolean" ? (value ? "Yes" : "No") : typeof value === "string" ? value : number(value)}</dd></div>)}</dl>
      </details>}
      <ObjectStatistics model={stats} />
      <ExploratoryGrouping objects={objects} result={grouped}
        onResult={(result) => setGroups(result ? { result, objects } : null)}
        selected={selected} onSelect={(id) => select(id, true)} colorOverlay={colorOverlay} onColorOverlay={setColorOverlay}
        provenance={{ image_id: image.id, raster_sha256: image.raster.sha256, processed_at: timestamp,
          object_measurement_method: OBJECT_METHOD_VERSION, correction_count: editCount, config, calibration }} />
    </section>
  );
}
