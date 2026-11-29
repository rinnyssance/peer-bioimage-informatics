import React, { useMemo, useState } from "react";
import { csv } from "../core.js";
import { download, number, OBSERVATION_FIELDS } from "../browser-io.js";
import {
  observationView,
  calibrationReference,
  originLabel,
} from "../record-view.js";
import ObservationDetails from "./ObservationDetails.jsx";
import { Icon } from "./InterfaceElements.jsx";

export default function ObservationRecords({
  active,
  model,
  selected,
  onSelect,
  onShow,
  onRemove,
  onOpenSession,
  onSaveSession,
}) {
  const [query, setQuery] = useState(""),
    [origin, setOrigin] = useState(""),
    [type, setType] = useState("");
  const [sortBy, setSortBy] = useState("observed_at"),
    [direction, setDirection] = useState("desc");
  const visible = useMemo(
    () =>
      observationView(model.rows, { query, origin, type, sortBy, direction }),
    [model.rows, query, origin, type, sortBy, direction],
  );
  const clear = () => {
    setQuery("");
    setOrigin("");
    setType("");
  };
  function sort(field) {
    if (sortBy === field)
      setDirection((current) => (current === "asc" ? "desc" : "asc"));
    else {
      setSortBy(field);
      setDirection("asc");
    }
  }
  function heading(field, label) {
    return (
      <th
        scope="col"
        aria-sort={
          sortBy === field
            ? direction === "asc"
              ? "ascending"
              : "descending"
            : "none"
        }
      >
        <button
          className="sort-heading"
          onClick={() => sort(field)}
          aria-label={`Sort by ${label}`}
          data-sort={field}
        >
          {label}
          <Icon
            name="chevron"
            size={14}
            className={sortBy === field && direction === "asc" ? "rotate" : ""}
          />
        </button>
      </th>
    );
  }
  const exportRows = (rows, name) =>
    download(csv(rows, OBSERVATION_FIELDS), name);
  return (
    <section id="observations" className="view" hidden={!active}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">RESEARCH RECORDS / TRACEABILITY</div>
          <h1>Observation records</h1>
          <p>The image, the endpoints, and the context.</p>
        </div>
        <div className="button-row">
          <button onClick={onOpenSession}>
            <Icon name="records" /> Open session
          </button>
          <button
            onClick={onSaveSession}
            disabled={!model.image || model.saving || model.loading}
          >
            <Icon name="save" /> Save session
          </button>
        </div>
      </div>
      <div className="records-layout">
        <section className="panel records-panel">
          <div className="records-toolbar">
            <label className="search-label">
              <span>Search observations</span>
              <span className="search-input">
                <Icon name="search" size={17} />
                <input
                  id="records-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Sample, object, observer, source or notes"
                />
              </span>
            </label>
            <label>
              Provenance
              <select
                id="records-origin"
                value={origin}
                onChange={(event) => setOrigin(event.target.value)}
              >
                <option value="">All origins</option>
                <option value="USER_OBSERVATION">User-reported</option>
                <option value="AI_PREPARED_EXAMPLE">AI-prepared example</option>
                <option value="IMPORTED_UNVERIFIED">
                  Imported · unverified
                </option>
              </select>
            </label>
            <label>
              Measurement
              <select
                id="records-type"
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option value="">All types</option>
                <option value="LENGTH">Length</option>
                <option value="WIDTH">Width</option>
              </select>
            </label>
          </div>
          <div className="record-scope">
            <p id="records-count" role="status">
              {visible.length} of {model.rows.length} line records
            </p>
            <div className="button-row">
              <button
                id="export-records-visible"
                className="primary"
                disabled={!visible.length}
                onClick={() =>
                  exportRows(visible, "peer-observations-filtered.csv")
                }
              >
                <Icon name="export" size={16} /> Export filtered (
                {visible.length})
              </button>
              <button
                id="export-records-all"
                disabled={!model.rows.length}
                onClick={() =>
                  exportRows(model.rows, "peer-observations-all.csv")
                }
              >
                Export all ({model.rows.length})
              </button>
            </div>
          </div>
          <div
            className="table-scroll"
            tabIndex={0}
            aria-label="Scrollable observation records"
          >
            <table className="records-table">
              <thead>
                <tr>
                  {heading("cell_id", "Object")}
                  {heading("sample_id", "Sample")}
                  {heading("measurement_type", "Type")}
                  {heading("distance_px", "Distance (px)")}
                  {heading("distance_um", "Distance (µm)")}
                  <th scope="col">Calibration provenance</th>
                  {heading("observer", "Observer")}
                  {heading("observed_at", "Recorded")}
                  <th scope="col">Image / source</th>
                  <th scope="col">Notes</th>
                </tr>
              </thead>
              <tbody id="record-rows">
                {visible.map((row) => {
                  const reference = calibrationReference(row);
                  return (
                    <tr
                      key={row.measurement_id}
                      data-measurement-id={row.measurement_id}
                      data-selected={
                        selected?.measurement_id === row.measurement_id
                      }
                    >
                      <td>
                        <button
                          className="record-object"
                          aria-label={`Inspect ${row.cell_id} ${row.measurement_type.toLowerCase()}`}
                          aria-pressed={
                            selected?.measurement_id === row.measurement_id
                          }
                          onClick={() => onSelect(row.measurement_id)}
                        >
                          {row.cell_id}
                        </button>
                        <span className="row-origin">{originLabel(row)}</span>
                      </td>
                      <td>{row.sample_id}</td>
                      <td>
                        <span className="badge">{row.measurement_type}</span>
                      </td>
                      <td className="numeric">{number(row.distance_px, 3)}</td>
                      <td className="numeric">{number(row.distance_um, 3)}</td>
                      <td>
                        {row.um_per_px == null ? (
                          "Pixels only"
                        ) : (
                          <>
                            <span className="mono">{row.um_per_px} µm/px</span>
                            <span className="cell-secondary">
                              {reference?.method === "pixel_size"
                                ? "Pixel size"
                                : "Reference line"}{" "}
                              · {reference?.source || "Source not supplied"}
                            </span>
                          </>
                        )}
                      </td>
                      <td>{row.observer}</td>
                      <td>
                        <time dateTime={row.observed_at}>
                          {row.observed_at}
                        </time>
                      </td>
                      <td>
                        <span>{model.image?.name}</span>
                        <span className="cell-secondary mono">
                          {row.image_id}
                        </span>
                        <span
                          className="cell-secondary source-excerpt"
                          title={row.source}
                        >
                          {row.source}
                        </span>
                      </td>
                      <td className="note-cell">
                        <span title={row.notes || ""}>{row.notes || "—"}</span>
                      </td>
                    </tr>
                  );
                })}
                {!visible.length && (
                  <tr>
                    <td colSpan={10} className="empty">
                      {model.rows.length ? (
                        <>
                          No matching observations.{" "}
                          <button onClick={clear}>Clear filters</button>
                        </>
                      ) : (
                        "No observations for this image yet. Return to the workspace to record a line."
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="table-footnote">
            <p>
              Coordinates and saved scales are exported unchanged. Select an
              object to inspect the complete record.
            </p>
            {(query || origin || type) && (
              <button onClick={clear}>Clear filters</button>
            )}
          </div>
        </section>
        <aside className="record-inspector">
          {selected &&
            !visible.some(
              (row) => row.measurement_id === selected.measurement_id,
            ) && (
              <p className="callout">
                The selected record is outside the current filter.
              </p>
            )}
          <ObservationDetails
            row={selected}
            model={model}
            onShow={onShow}
            onRemove={onRemove}
          />
        </aside>
      </div>
    </section>
  );
}
