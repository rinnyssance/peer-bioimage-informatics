import React, { useEffect, useMemo, useRef, useState } from "react";
import { FEATURES, distribution, reviewStatistics } from "../science/object-statistics.js";
import { number } from "../browser-io.js";

export function useObjectStatistics(rows) {
  const [feature, setFeature] = useState("area_px2");
  const [rules, setRules] = useState([]);
  const parsed = useMemo(() => rules.map((rule) => ({
    key: rule.key, min: rule.min === "" ? -Infinity : Number(rule.min),
    max: rule.max === "" ? Infinity : Number(rule.max),
  })), [rules]);
  const invalid = parsed.some(({ min, max }) => Number.isNaN(min) || Number.isNaN(max) || min > max);
  const active = useMemo(() => parsed.filter(({ min, max }) => min !== -Infinity || max !== Infinity), [parsed]);
  const result = useMemo(() => invalid ? null : reviewStatistics(rows, feature, active), [rows, feature, active, invalid]);
  return { feature, setFeature, rules, setRules, invalid, result };
}

function FeatureOptions() {
  return Object.entries(FEATURES).map(([key, label]) => <option key={key} value={key}>{label}</option>);
}

function Scatter({ rows, xFeature, yFeature }) {
  const canvas = useRef(null);
  useEffect(() => {
    const context = canvas.current.getContext("2d");
    const { width, height } = canvas.current;
    const ink = getComputedStyle(canvas.current).color;
    const points = rows.filter((row) => Number.isFinite(row[xFeature]) && Number.isFinite(row[yFeature]));
    const x = distribution(points.map((row) => row[xFeature]));
    const y = distribution(points.map((row) => row[yFeature]));
    context.clearRect(0, 0, width, height);
    context.fillStyle = ink;
    context.strokeStyle = ink;
    context.font = "12px system-ui";
    if (!x || !y) {
      context.fillText("No paired measurements", 14, 24);
      return;
    }
    const left = 66, right = width - 16, top = 14, bottom = height - 26;
    const position = (value, range) => range.max === range.min ? 0.5 : (value - range.min) / (range.max - range.min);
    context.beginPath();
    context.moveTo(left, top);
    context.lineTo(left, bottom);
    context.lineTo(right, bottom);
    context.stroke();
    context.fillText(number(y.max), 3, top + 4);
    if (y.min !== y.max) context.fillText(number(y.min), 3, bottom);
    context.fillText(number(x.min), left, bottom + 18);
    if (x.min !== x.max) {
      const label = number(x.max);
      context.fillText(label, right - context.measureText(label).width, bottom + 18);
    }
    context.globalAlpha = 0.7;
    for (const row of points) {
      context.beginPath();
      context.arc(left + (right - left) * position(row[xFeature], x),
        bottom - (bottom - top) * position(row[yFeature], y), 2.5, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }, [rows, xFeature, yFeature]);
  return <canvas ref={canvas} width={420} height={188} role="img"
    aria-label={FEATURES[xFeature] + " versus " + FEATURES[yFeature] + " scatterplot"} />;
}

export default function ObjectStatistics({ model }) {
  const [yFeature, setYFeature] = useState("circularity");
  const { feature, setFeature, rules, setRules, invalid, result } = model;
  const summary = result?.distribution;
  const update = (index, key, value) =>
    setRules((current) => current.map((rule, i) => i === index ? { ...rule, [key]: value } : rule));
  return (
    <details className="scientific-statistics">
      <summary>Statistics and filters</summary>
      <div className="scientific-fields">
        <label>Distribution feature<select value={feature} onChange={(e) => setFeature(e.target.value)}><FeatureOptions /></select></label>
        <label>Scatterplot Y feature<select value={yFeature} onChange={(e) => setYFeature(e.target.value)}><FeatureOptions /></select></label>
      </div>
      <p>Filters affect the statistical sample. A MAD flag suggests manual review and leaves the object in the sample.</p>
      {rules.map((rule, i) => (
        <fieldset key={i}>
          <legend>Filter {i + 1}</legend>
          <div className="scientific-fields">
            <label>Feature<select value={rule.key} onChange={(e) => update(i, "key", e.target.value)}><FeatureOptions /></select></label>
            <label>Minimum<input type="number" step="any" value={rule.min} onChange={(e) => update(i, "min", e.target.value)} /></label>
            <label>Maximum<input type="number" step="any" value={rule.max} onChange={(e) => update(i, "max", e.target.value)} /></label>
            <button onClick={() => setRules(rules.filter((_, index) => i !== index))}>Remove filter {i + 1}</button>
          </div>
        </fieldset>
      ))}
      <button disabled={rules.length === 6} onClick={() => setRules([...rules, { key: feature, min: "", max: "" }])}>Add statistical filter</button>
      {invalid && <p role="alert">Each minimum must be at most its maximum.</p>}
      {result && <p>{result.included.length} objects in the statistical sample. {result.outliers.size} flagged for review.</p>}
      {summary && <>
        <dl className="scientific-fields">
          {Object.entries({
            "Values": summary.n, "Mean": summary.mean, "Median": summary.median,
            "Population SD": summary.sd, "IQR": summary.q3 - summary.q1, "MAD": summary.mad,
          }).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{number(value)}</dd></div>)}
        </dl>
        <div className="scientific-histogram" role="img" aria-label={FEATURES[feature] + " histogram"}>
          {summary.bins.map((value, index) => (
            <div key={index} title={value + " objects"}
              style={{ "--bar-height": (100 * value / Math.max(...summary.bins)) + "%" }} />
          ))}
        </div>
        <p>{number(summary.min)} to {number(summary.max)} · {FEATURES[feature]} · {summary.bins.length} bins</p>
        <Scatter rows={result.included} xFeature={feature} yFeature={yFeature} />
        <p>{FEATURES[feature]} (X) · {FEATURES[yFeature]} (Y)</p>
      </>}
    </details>
  );
}
