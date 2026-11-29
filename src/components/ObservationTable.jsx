import React from "react";
import { observationOrigin } from "../core.js";
import { number } from "../browser-io.js";
import SessionControls from "./SessionControls.jsx";

export default function ObservationTable({
  model,
  onRemove,
  onExport,
  onSaveSession,
  onInspect,
  selectedId,
}) {
  const { rows } = model;
  const hasExamples = rows.some(
    (row) => observationOrigin(row) === "AI_PREPARED_EXAMPLE",
  );
  return (
    <section className="panel observation-panel">
      <div className="section-heading">
        <div>
          <div className="eyebrow">OBSERVATION LOG</div>
          <h2>Every measurement has a starting point.</h2>
        </div>
        <div className="button-row">
          <span className="badge" id="row-count">
            {rows.length} RECORD{rows.length === 1 ? "" : "S"}
          </span>
          <button id="download-csv" onClick={onExport} disabled={!rows.length}>
            Export all CSV
          </button>
          {onSaveSession && (
            <SessionControls
              onSave={onSaveSession}
              busy={model.saving || model.loading}
              disabled={!model.image}
            />
          )}
        </div>
      </div>
      <p className="table-note" id="observation-note">
        {hasExamples
          ? "Example lines are labeled AI-prepared. New observations retain your observer ID. Measurements stay in this tab until you export them."
          : "Your observations remain in this browser tab. Download CSV or save a session before leaving."}
      </p>
      <p id="draft-status" className="fine" role="status">
        {model.draftStatus}
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Object</th>
              <th>Type</th>
              <th>Distance (px)</th>
              <th>Distance (µm)</th>
              <th>Observer</th>
              <th>Source</th>
              <th>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody id="observation-rows">
            {rows.length ? (
              rows.map((row) => {
                const origin = observationOrigin(row);
                return (
                  <tr
                    key={row.measurement_id}
                    data-selected={selectedId === row.measurement_id}
                  >
                    <td>
                      <button
                        className="record-object"
                        onClick={() => onInspect?.(row.measurement_id)}
                        aria-label={`Inspect ${row.cell_id} ${row.measurement_type.toLowerCase()}`}
                      >
                        {row.cell_id}
                      </button>
                    </td>
                    <td>
                      <span className="badge">{row.measurement_type}</span>
                    </td>
                    <td className="numeric">{number(row.distance_px, 3)}</td>
                    <td className="numeric">{number(row.distance_um, 3)}</td>
                    <td>
                      {origin === "AI_PREPARED_EXAMPLE"
                        ? "AI demonstration"
                        : row.observer}
                    </td>
                    <td>
                      <small>
                        {origin === "AI_PREPARED_EXAMPLE"
                          ? "Worked example"
                          : origin === "USER_OBSERVATION"
                            ? "User-reported observation"
                            : "Imported (unverified)"}
                      </small>
                    </td>
                    <td>
                      <button
                        className="remove-row"
                        data-remove={row.measurement_id}
                        onClick={() => onRemove(row.measurement_id)}
                        aria-label={`Remove ${row.cell_id} ${row.measurement_type.toLowerCase()}`}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td className="empty" colSpan={7}>
                  No observations yet. Select two endpoints and save your first
                  measurement.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
