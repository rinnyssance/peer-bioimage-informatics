import React, { useState } from "react";
import {
  csv,
  observationOrigin,
  pairMeasurements,
  summarize,
} from "../core.js";
import {
  assetPath,
  download,
  number,
  OBSERVATION_FIELDS,
} from "../browser-io.js";
import { publishedView, linesForPairs } from "../record-view.js";

const FEATURES = [
  ["Cells_AreaShape_Area", "Cell area (px²)"],
  ["Nuclei_AreaShape_Area", "Nucleus area (px²)"],
  ["Nuclei_AreaShape_MajorAxisLength", "Nuclear major axis (px)"],
  ["Nuclei_AreaShape_MinorAxisLength", "Nuclear minor axis (px)"],
];

function Metric({ label, value, caption }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{caption}</small>
    </div>
  );
}

function Histogram({ values, unit }) {
  const stats = summarize(values);
  if (!stats.count)
    return <p className="empty">In Workspace, select two endpoints and save a measurement. Check units and filters if the plot stays empty.</p>;
  const span = stats.max - stats.min || 1,
    bins = 7,
    counts = Array(bins).fill(0);
  for (const value of values.filter(
    (value) => Number.isFinite(Number(value)) && value !== null && value !== "",
  )) {
    counts[
      Math.min(
        bins - 1,
        Math.floor(((Number(value) - stats.min) / span) * bins),
      )
    ]++;
  }
  const maximum = Math.max(...counts);
  return (
    <svg
      viewBox="0 0 640 190"
      role="img"
      aria-label={`Histogram of ${stats.count} values in ${unit}`}
    >
      <line x1="35" y1="150" x2="620" y2="150" stroke="var(--line)" />
      {counts.map((count, index) => (
        <g key={index}>
          <rect
            x={43 + index * 81}
            y={150 - (count / maximum) * 115}
            width="58"
            height={(count / maximum) * 115}
            fill="var(--copper)"
            opacity={0.45 + index * 0.07}
          />
          <text
            x={72 + index * 81}
            y={140 - (count / maximum) * 115}
            textAnchor="middle"
            fill="var(--muted)"
            fontSize="12"
          >
            {count}
          </text>
        </g>
      ))}
      <text x="35" y="177" fill="var(--muted)" fontSize="12">
        {number(stats.min)} {unit}
      </text>
      <text x="620" y="177" textAnchor="end" fill="var(--muted)" fontSize="12">
        {number(stats.max)} {unit}
      </text>
    </svg>
  );
}

function DataTable({ published, rows, pairs }) {
  if (published) {
    const filtered = rows;
    return (
      <table>
        <thead>
          <tr>
            <th>Plate</th>
            <th>Well</th>
            <th>Cell area (px²)</th>
            <th>Nucleus area (px²)</th>
            <th>Major axis (px)</th>
            <th>Minor axis (px)</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((row) => (
            <tr
              key={JSON.stringify([
                row.Image_Metadata_Plate,
                row.Image_Metadata_Well,
              ])}
              data-profile-key={JSON.stringify([
                row.Image_Metadata_Plate,
                row.Image_Metadata_Well,
              ])}
            >
              <td>{row.Image_Metadata_Plate}</td>
              <td>{row.Image_Metadata_Well}</td>
              {FEATURES.map(([key]) => (
                <td key={key} className="numeric">
                  {number(row[key])}
                </td>
              ))}
            </tr>
          ))}
          {!filtered.length && (
            <tr>
              <td colSpan={6} className="empty">
                No matching wells.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    );
  }
  const filtered = pairs;
  return (
    <table>
      <thead>
        <tr>
          <th>Sample / object</th>
          <th>Length (px)</th>
          <th>Width (px)</th>
          <th>Aspect ratio</th>
          <th>Pair status</th>
        </tr>
      </thead>
      <tbody>
        {filtered.map((pair) => (
          <tr
            key={JSON.stringify([pair.sample_id, pair.image_id, pair.cell_id])}
          >
            <td>
              {pair.sample_id} / {pair.cell_id}
            </td>
            <td className="numeric">
              {pair.LENGTH.length === 1
                ? number(pair.LENGTH[0].distance_px, 3)
                : "—"}
            </td>
            <td className="numeric">
              {pair.WIDTH.length === 1
                ? number(pair.WIDTH[0].distance_px, 3)
                : "—"}
            </td>
            <td className="numeric">{number(pair.aspect_ratio, 3)}</td>
            <td>{pair.status}</td>
          </tr>
        ))}
        {!filtered.length && (
          <tr>
            <td colSpan={5} className="empty">
              No observations yet. Start in the workspace.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export default function ResearchData({
  active,
  model,
  announce,
  sketchOpen,
  onToggleSketch,
  children,
}) {
  const [dataset, setDataset] = useState("published");
  const [feature, setFeature] = useState(FEATURES[0][0]);
  const [filter, setFilter] = useState("");
  const published = dataset === "published",
    rows = published ? (model.datasets?.profiles ?? []) : model.rows;
  const pairs = pairMeasurements(model.rows);
  const query = filter.toLowerCase().trim();
  const visiblePairs = pairs.filter((pair) =>
    (pair.cell_id + " " + pair.sample_id).toLowerCase().includes(query),
  );
  const visibleRows = published
    ? publishedView(rows, filter)
    : linesForPairs(rows, visiblePairs);
  const values = visibleRows.map((row) =>
    Number(published ? row[feature] : row.distance_px),
  );
  const stats = summarize(values),
    unit = published && feature.endsWith("_Area") ? "px²" : "px";
  const validPairs = visiblePairs.filter((pair) => pair.aspect_ratio !== null);
  const countOrigin = (origin) =>
    model.rows.filter((row) => observationOrigin(row) === origin).length;
  const choose = (next) => {
    setDataset(next);
    setFilter("");
  };
  function exportData(scope) {
    const exported = scope === "all" ? rows : visibleRows;
    if (!exported.length) {
      announce("There are no observations to export yet.", true);
      return;
    }
    // The same derived row identities feed the visible view and scoped export.
    // Paired-object tables export their constituent raw line records explicitly.
    download(
      csv(exported, published ? Object.keys(exported[0]) : OBSERVATION_FIELDS),
      published
        ? "peer-published-well-profiles.csv"
        : "peer-image-measurements.csv",
    );
  }
  return (
    <section id="measurements" className="view" hidden={!active}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MEASUREMENTS / DESCRIPTIVE ANALYSIS</div>
          <h1>Datasets</h1>
          <p>
            Inspect the values, understand the units, and preserve the raw
            records.
          </p>
        </div>
        <div className="button-row">
          <button aria-pressed={sketchOpen} onClick={onToggleSketch}>
            Sketchbook
          </button>
          <button
            id="export-data"
            className="primary"
            onClick={() => exportData("visible")}
            disabled={!visibleRows.length}
          >
            Export filtered {published ? "CSV" : "lines"} ({visibleRows.length})
          </button>
          <button
            id="export-data-all"
            onClick={() => exportData("all")}
            disabled={!rows.length}
          >
            Export all {published ? "CSV" : "lines"} ({rows.length})
          </button>
        </div>
      </div>
      {children}
      <div className="tabs" role="group" aria-label="Dataset">
        <button
          id="dataset-published"
          className={published ? "active" : ""}
          aria-pressed={published}
          onClick={() => choose("published")}
        >
          Published well profiles
        </button>
        <button
          id="dataset-manual"
          className={!published ? "active" : ""}
          aria-pressed={!published}
          onClick={() => choose("manual")}
        >
          Image measurements
        </button>
      </div>
      <p id="dataset-scope" className="table-note">
        {published
          ? `${visibleRows.length} of ${rows.length} experimental wells shown. Charts and filtered exports use this scope.`
          : `${visiblePairs.length} paired-object rows shown; filtered exports contain their ${visibleRows.length} original line records.`}
      </p>
      <div id="dataset-description" className="callout">
        {published
          ? "Published MCF-7 morphology profiles · 24 selected experimental wells · Each value is a well average from Cytominer Gallery / BBBC021. These records are separate from the image-measurement example."
          : `Endpoint-based image observations · ${countOrigin("USER_OBSERVATION")} user-reported observations, ${countOrigin("IMPORTED_UNVERIFIED")} unverified imports and ${countOrigin("AI_PREPARED_EXAMPLE")} AI demonstration lines. Original pixels are retained; saved calibration may differ between records.`}
      </div>
      <div id="metrics" className="metrics-grid">
        {published ? (
          <>
            <Metric
              label="Experimental wells"
              value={visibleRows.length}
              caption="Convenience subset, not cells"
            />
            <Metric
              label="Mean of well means"
              value={number(stats.mean)}
              caption={unit + " · selected feature"}
            />
            <Metric
              label="Median of well means"
              value={number(stats.median)}
              caption={unit + " · selected feature"}
            />
            <Metric
              label="Missing selected values"
              value={
                visibleRows.filter(
                  (row) =>
                    !Number.isFinite(+row[feature]) || row[feature] === "",
                ).length
              }
              caption="No imputation"
            />
          </>
        ) : (
          <>
            <Metric
              label="Line observations"
              value={visibleRows.length}
              caption="Includes labeled demonstration lines"
            />
            <Metric
              label="Valid paired objects"
              value={validPairs.length}
              caption="One length and one width per key"
            />
            <Metric
              label="Mean line distance"
              value={number(stats.mean)}
              caption="px · current image only"
            />
            <Metric
              label="Pairs needing review"
              value={visiblePairs.length - validPairs.length}
              caption="Missing or repeated measurement type"
            />
          </>
        )}
      </div>
      <div className="data-grid">
        <section className="panel">
          <div className="section-heading">
            <h2 id="distribution-title">
              {published
                ? "Distribution of well means"
                : "Distribution of line distances"}
            </h2>
            <label className="sr-only" htmlFor="feature">
              Measurement feature
            </label>
            <select
              id="feature"
              value={feature}
              onChange={(event) => setFeature(event.target.value)}
              hidden={!published}
            >
              {FEATURES.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div id="histogram">
            <Histogram values={values} unit={unit} />
          </div>
          <p id="histogram-note" className="fine">
            {published
              ? "Each bar counts experimental wells. These values have already been averaged over cellular objects."
              : "Length and width lines are shown together for inspection. They are not independent biological samples."}
          </p>
        </section>
        <section className="panel analysis-note">
          <div className="eyebrow">READ THE ROW CORRECTLY</div>
          <h2 id="analysis-title">
            {published ? "A well is not a cell." : "A pair needs context."}
          </h2>
          <p id="analysis-description">
            {published
              ? "These measurements were produced by the original researchers and averaged by well. Keep the units in pixels, preserve the raw source, and use these summaries to practice data inspection. This subset mixes conditions and cannot establish a treatment effect."
              : "Pair length and width by sample, image, and object. Repeated types are flagged. An aspect ratio is calculated only for a unique valid pair. A second measurement of one nucleus is a repeat, not a new biological sample."}
          </p>
          <a
            href={assetPath("research/README.md")}
            target="_blank"
            rel="noopener"
            className="text-link"
          >
            Full data documentation
          </a>
        </section>
      </div>
      <section className="panel">
        <div className="section-heading">
          <h2 id="data-title">
            {published
              ? "Published morphology profiles"
              : "Paired image observations"}
          </h2>
          <label className="search-label">
            <span className="sr-only">Filter table</span>
            <input
              id="data-filter"
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filter by plate or object…"
            />
          </label>
        </div>
        <div className="table-scroll" id="data-table">
          <DataTable
            published={published}
            rows={visibleRows}
            pairs={visiblePairs}
          />
        </div>
      </section>
    </section>
  );
}
