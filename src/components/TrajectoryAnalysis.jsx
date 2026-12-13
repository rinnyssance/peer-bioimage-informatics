import React, { useEffect, useMemo, useRef, useState } from "react";
import { csv } from "../core.js";
import { download, number } from "../browser-io.js";
import { distribution } from "../science/object-statistics.js";
import { logLogSlope, meanSquareDisplacement } from "../science/trajectories.js";
import TrajectoryWorker from "../science/trajectory.worker.js?worker&inline";
import FeatureEvidence from "./FeatureEvidence.jsx";

function Chart({ series, title, xLabel, yLabel, imageCoordinates = false }) {
  const canvas = useRef(null);
  useEffect(() => {
    const context = canvas.current.getContext("2d"), { width, height } = canvas.current;
    const color = getComputedStyle(canvas.current).color;
    context.clearRect(0, 0, width, height);
    context.font = "12px system-ui";
    context.strokeStyle = context.fillStyle = color;
    const dots = series.flat();
    if (!dots.length) {
      context.fillText("No eligible observations", 14, 24);
      return;
    }
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (const [x, y] of dots) {
      xmin = Math.min(xmin, x); xmax = Math.max(xmax, x);
      ymin = Math.min(ymin, y); ymax = Math.max(ymax, y);
    }
    const left = 72, right = width - 20, top = 16, bottom = height - 26;
    let xSpan = xmax - xmin, ySpan = ymax - ymin;
    if (imageCoordinates) {
      const scale = Math.max(xSpan / (right - left), ySpan / (bottom - top)) || 1;
      const expandedX = scale * (right - left), expandedY = scale * (bottom - top);
      xmin -= (expandedX - xSpan) / 2;
      ymin -= (expandedY - ySpan) / 2;
      xSpan = expandedX; ySpan = expandedY;
    }
    context.beginPath();
    context.moveTo(left, top);
    context.lineTo(left, bottom);
    context.lineTo(right, bottom);
    context.stroke();
    context.fillText(number(ymin + (imageCoordinates ? 0 : ySpan)), 3, top + 5);
    if (ySpan) context.fillText(number(ymin + (imageCoordinates ? ySpan : 0)), 3, bottom);
    context.fillText(number(xmin), left, bottom + 17);
    if (xSpan) {
      const label = number(xmin + xSpan);
      context.fillText(label, right - context.measureText(label).width, bottom + 17);
    }
    const xAt = (x) => xSpan ? left + (right - left) * (x - xmin) / xSpan : (left + right) / 2;
    const yAt = (y) => ySpan ? (imageCoordinates ? top + (bottom - top) * (y - ymin) / ySpan :
      bottom - (bottom - top) * (y - ymin) / ySpan) : (top + bottom) / 2;
    context.lineWidth = 1.7;
    for (const [index, line] of series.entries()) {
      context.strokeStyle = context.fillStyle = index ? `hsl(${(index * 137) % 360} 60% 45%)` : color;
      context.beginPath();
      for (const [x, y] of line) context.lineTo(xAt(x), yAt(y));
      context.stroke();
      for (const [x, y] of line) {
        context.beginPath();
        context.arc(xAt(x), yAt(y), 2.2, 0, Math.PI * 2);
        context.fill();
      }
    }
  }, [series, imageCoordinates]);
  return <figure>
    <figcaption>{title}</figcaption>
    <canvas ref={canvas} width="440" height="220" role="img" aria-label={title} />
    <p>{xLabel} (X) · {yLabel} (Y)</p>
  </figure>;
}

function Histogram({ values, unit, title }) {
  const result = distribution(values);
  if (!result) return null;
  return <figure>
    <figcaption>{title}</figcaption>
    <div className="scientific-histogram" role="img" aria-label={title}>
      {result.bins.map((value, i) => <div key={i} title={value + " observations"}
        style={{ "--bar-height": 100 * value / Math.max(...result.bins) + "%" }} />)}
    </div>
    <p>{number(result.min)} to {number(result.max)} {unit} · {result.n} observations</p>
  </figure>;
}

export default function TrajectoryAnalysis({ rows, calibration, runId, timingBasis, enabled = true }) {
  const [open, setOpen] = useState(false);
  const [simulation, setSimulation] = useState("");
  const [fiducial, setFiducial] = useState("");
  const [minPoints, setMinPoints] = useState("2");
  const [lag, setLag] = useState("");
  const [segmentId, setSegmentId] = useState("");
  const [logScale, setLogScale] = useState(false);
  const [trackingReference, setTrackingReference] = useState(null);
  const [referenceError, setReferenceError] = useState("");
  const [tolerance, setTolerance] = useState("5");
  const [result, setResult] = useState(null);
  const [evidenceRecords, setEvidenceRecords] = useState([]);
  const session = useMemo(() => ({ rows, simulation, reference: trackingReference && { points: trackingReference, tolerance: Number(tolerance) }, options: {
    calibration, fiducial: fiducial === "" ? null : Number(fiducial), minPoints: Number(minPoints),
    lagWidth: lag === "" ? undefined : Number(lag),
  } }), [rows, simulation, calibration, fiducial, minPoints, lag, trackingReference, tolerance]);
  useEffect(() => {
    if (!enabled || !open || (!rows.length && !simulation)) return;
    let worker;
    try {
      worker = new TrajectoryWorker();
      worker.onmessage = ({ data }) => setResult({ session, ...data });
      worker.onerror = () => setResult({ session, error: "Trajectory worker could not finish the analysis." });
      worker.postMessage(session);
    } catch (error) {
      setResult({ session, error: error.message });
    }
    return () => worker?.terminate();
  }, [enabled, open, session, rows.length, simulation]);
  const current = enabled && open && result?.session === session ? result : null;
  const plots = current?.plots;
  const selected = plots?.segments.find((segment) => segment.id === segmentId);
  const preview = selected ? [selected] : plots?.segments ?? [];
  const msd = selected && plots.bin_width_s ? meanSquareDisplacement(preview, plots.bin_width_s, plots.max_lag_bins) : plots?.msd ?? [];
  const slope = logLogSlope(msd);
  const ids = open ? [...new Set(rows.filter((row) => row.x_px != null && !row.uncertain).map((row) => row.object_id))] : [];
  const steps = preview.flatMap((segment) => segment.steps);
  const movement = preview.map(({ points, steps, ...summary }) => summary);
  const units = plots?.units;
  const labelTargets = movement.slice(0, 500).map((segment) => {
    const { id, ...measurements } = segment;
    return {
      scope: "trajectory", target_id: id, title: "Track " + id,
      run_id: simulation ? "simulation-" + simulation : runId,
      source: { kind: simulation ? "simulation" : "tracking",
        acquisition_id: simulation ? "synthetic-" + simulation : runId, condition: units },
      feature_method: plots.method,
      features: Object.fromEntries(Object.entries(measurements).filter(([key, value]) =>
        !["object_id", "segment", "first_sample", "last_sample"].includes(key) && Number.isFinite(value))),
    };
  });
  function exportCSV(data, name) {
    const metadata = data.map((row) => ({ run: simulation ? "simulation-" + simulation : runId,
      length_unit: units, method: plots.method, fiducial: plots.fiducial_id,
      timing_basis: simulation ? "Simulated 1 s sampling" : timingBasis, ...row }));
    if (metadata.length) download(csv(metadata, Object.keys(metadata[0])), name);
  }
  return <details className="trajectory-analysis" onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary>Trajectory analysis</summary>
    <p>Mean squared displacement (MSD) averages squared distances across time intervals. Check time spacing, scale and uncertain IDs before comparing paths.</p>
    <div className="scientific-fields">
      <label>Trajectory source<select value={simulation} onChange={(e) => { setSimulation(e.target.value); setSegmentId(""); }}>
        <option value="">Current tracking run</option>
        <option value="linear">Simulated constant velocity</option>
        <option value="stationary">Simulated stationary target</option>
        <option value="brownian">Simulated Brownian path</option>
      </select></label>
      {!simulation && rows.length > 0 && <label>Stationary fiducial for drift correction
        <select value={fiducial} onChange={(e) => setFiducial(e.target.value)}>
          <option value="">Uncorrected image coordinates</option>
          {ids.slice(0, 1000).map((id) => <option value={id} key={id}>Track {id}</option>)}
        </select>
      </label>}
      <label>Minimum consecutive observations<input type="number" min="2" max="120" step="1" value={minPoints}
        onChange={(e) => setMinPoints(e.target.value)} /></label>
      <label>MSD lag bin width (s)<input type="number" min="0" step="any" value={lag} placeholder="Median sample interval"
        onChange={(e) => setLag(e.target.value)} /></label>
    </div>
    <p>{simulation ? "Simulated positions at known one-second intervals." :
      "Motion uses consecutive detections that passed the association checks in the recorded image grid. Use a known stationary reference to subtract estimated translation."}</p>
    {!simulation && !rows.length && <p>Finish a tracking run or select a simulated trajectory.</p>}
    {current?.error && <p role="alert">{current.error}</p>}
    {!simulation && rows.length > 0 && <details>
      <summary>Tracking reference comparison</summary>
      <p>Load independent reference points for this run as a JSON array. Each point needs a sample number, a string object_id, and x_px and y_px in the original video grid. Include all target objects in each annotated sample.</p>
      <label>Tracking reference JSON<input type="file" accept=".json" onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setReferenceError("");
        try {
          if (file.size > 2 * 1024 * 1024) throw new Error("Tracking references must be smaller than 2 MiB.");
          const data = JSON.parse(await file.text());
          if (!Array.isArray(data)) throw new Error("Tracking references need an array of points.");
          setTrackingReference(data);
        } catch (error) {
          setReferenceError(error.message);
        }
      }} /></label>
      <label>Maximum position error (px)<input type="number" min="0" step="any" value={tolerance}
        onChange={(e) => setTolerance(e.target.value)} /></label>
      {trackingReference && <button onClick={() => setTrackingReference(null)}>Clear tracking reference</button>}
      {referenceError && <p role="alert">{referenceError}</p>}
      {current?.validation && <>
        <dl className="scientific-fields">{Object.entries(current.validation).map(([key, value]) =>
          <div key={key}><dt>{key.replaceAll("_", " ")}</dt><dd>{number(value)}</dd></div>)}</dl>
        <button onClick={() => exportCSV([current.validation], "peer-tracking-validation.csv")}>Export tracking validation CSV</button>
      </>}
    </details>}
    {plots && <>
      <p>{plots.segments.length} eligible continuous segments · {plots.rejected_rows} rows rejected for gaps, uncertainty or missing reference.</p>
      <label>Trajectory segment<select value={selected?.id ?? ""} onChange={(e) => setSegmentId(e.target.value)}>
        <option value="">All eligible segments</option>
        {plots.segments.slice(0, 500).map((segment) => <option key={segment.id} value={segment.id}>Track {segment.object_id}, segment {segment.segment}</option>)}
      </select></label>
      <div className="scientific-comparison trajectory-charts">
        <Chart title="Movement trajectories" xLabel={`X (${units})`} yLabel={`Y (${units})`} imageCoordinates
          series={preview.slice(0, 32).map(({ points }) => points.map(({ x, y }) => [x, y]))} />
        <Chart title={logScale ? "Log-log mean-square displacement" : "Mean-square displacement"}
          xLabel={logScale ? "log₁₀ lag (s)" : "Lag (s)"} yLabel={`${logScale ? "log₁₀ " : ""}MSD (${units}²)`}
          series={[msd.filter((entry) => !logScale || entry.msd > 0).map((entry) => logScale ?
            [Math.log10(entry.lag_s), Math.log10(entry.msd)] : [entry.lag_s, entry.msd])]} />
        <Histogram values={steps.map((step) => step.speed)} title="Instantaneous speed distribution" unit={units + "/s"} />
        <Histogram values={preview.map((segment) => segment.net_displacement)} title="Net displacement distribution" unit={units} />
      </div>
      {preview.length > 32 && <p>The trajectory plot shows the first 32 segments. Statistics and exports include the full selected set.</p>}
      <label><input type="checkbox" checked={logScale} onChange={(e) => setLogScale(e.target.checked)} /> Log-log MSD</label>
      {logScale && <p>{slope ? `Exploratory log-log slope: ${number(slope.slope)} across ${slope.bins} bins.` :
        "Slope requires at least three positive lag bins with at least three pairs each."}</p>}
      <div className="scientific-object-table" role="region" aria-label="Movement summary">
        <table><thead><tr><th>Track</th><th>Duration (s)</th><th>Distance ({units})</th>
          <th>Net displacement ({units})</th><th>Average speed ({units}/s)</th><th>Persistence</th></tr></thead>
          <tbody>{movement.slice(0, 30).map((row) => <tr key={row.id}><th scope="row">{row.id}</th>
            <td>{number(row.duration_s)}</td><td>{number(row.distance)}</td><td>{number(row.net_displacement)}</td>
            <td>{number(row.average_speed)}</td><td>{number(row.persistence)}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="scientific-commands">
        <button disabled={!movement.length} onClick={() => exportCSV(movement, "peer-trajectories.csv")}>Export trajectories CSV</button>
        <button disabled={!steps.length} onClick={() => exportCSV(steps, "peer-movement-steps.csv")}>Export movement steps CSV</button>
        <button disabled={!msd.length} onClick={() => exportCSV(msd, "peer-msd.csv")}>Export MSD CSV</button>
      </div>
    </>}
    {!enabled && <p>Pause or finish acquisition to review trajectory measurements.</p>}
    <FeatureEvidence targets={labelTargets} records={evidenceRecords} onRecords={setEvidenceRecords} />
  </details>;
}
