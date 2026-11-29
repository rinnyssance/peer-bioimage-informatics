import React from "react";
import { csv, pairMeasurements } from "../core.js";
import { download, number, OBSERVATION_FIELDS } from "../browser-io.js";
import {
  calibrationReference,
  objectKey,
  originLabel,
} from "../record-view.js";
import { Icon } from "./InterfaceElements.jsx";

export default function ObservationDetails({ row, model, onShow, onRemove }) {
  if (!row)
    return (
      <section className="panel observation-detail">
        <div className="panel-label">OBSERVATION INSPECTOR</div>
        <h2>Select a saved line.</h2>
        <p>
          Inspect its original endpoints, source, notes and the scale used when
          it was recorded.
        </p>
        <div className="empty-inspector">
          <Icon name="ruler" size={30} />
          <span>No observation selected</span>
        </div>
      </section>
    );
  const reference = calibrationReference(row);
  const pair = pairMeasurements(model.rows).find(
    (group) => objectKey(group) === objectKey(row),
  );
  const scale = row.um_per_px;
  let sourceURL = null;
  try {
    const url = new URL(row.source);
    if (["https:", "http:"].includes(url.protocol)) sourceURL = url.href;
  } catch {
    /* Local source notes stay plain text. */
  }
  return (
    <section
      className="panel observation-detail"
      aria-label="Selected observation details"
    >
      <div className="panel-label">
        SELECTED OBSERVATION{" "}
        <span className="badge">{row.measurement_type}</span>
      </div>
      <h2>Object {row.cell_id}</h2>
      <p className="origin-line">
        {originLabel(row)} · {row.observer}
      </p>
      <div className="selected-readout">
        <strong>{number(row.distance_px, 3)}</strong>
        <span>original px</span>
        {scale != null && (
          <span className="physical-readout">
            {number(row.distance_um, 3)} µm
          </span>
        )}
      </div>
      <dl className="record-metadata">
        <div>
          <dt>Sample</dt>
          <dd>{row.sample_id}</dd>
        </div>
        <div>
          <dt>Image ID</dt>
          <dd className="mono">{row.image_id}</dd>
        </div>
        <div>
          <dt>Recorded</dt>
          <dd>
            <time dateTime={row.observed_at}>{row.observed_at}</time>
          </dd>
        </div>
        <div>
          <dt>First endpoint</dt>
          <dd className="mono">
            ({row.x1_px}, {row.y1_px}) px
          </dd>
        </div>
        <div>
          <dt>Second endpoint</dt>
          <dd className="mono">
            ({row.x2_px}, {row.y2_px}) px
          </dd>
        </div>
        <div>
          <dt>Saved scale</dt>
          <dd>
            {scale == null
              ? "Pixels only · no physical scale"
              : `${scale} µm/pixel`}
          </dd>
        </div>
        <div>
          <dt>Paired line ratio</dt>
          <dd>
            {Number.isFinite(pair?.aspect_ratio)
              ? number(pair.aspect_ratio, 3)
              : pair?.status || "No valid length/width pair"}
          </dd>
        </div>
      </dl>
      {scale != null && (
        <div className="calibration-provenance">
          <h3>Calibration provenance</h3>
          <p>
            {reference?.method === "pixel_size"
              ? "Supplied pixel size"
              : "Reference line"}{" "}
            · <span className="mono">{row.calibration_id}</span>
          </p>
          <p>{reference?.source || "Scale source was not supplied."}</p>
          {reference?.method === "pixel_size" ? (
            <p>
              Entered: {reference.entered_pixel_size}{" "}
              {reference.entered_unit === "nm" ? "nm" : "µm"}/pixel
            </p>
          ) : (
            reference && (
              <p>
                Reference: ({reference.x1_px}, {reference.y1_px}) to (
                {reference.x2_px}, {reference.y2_px}) px; known length{" "}
                {reference.known_length_um} µm.
              </p>
            )
          )}
          {model.scale !== scale && (
            <p className="fine">
              The active scale differs. This record retains its saved
              calibration.
            </p>
          )}
        </div>
      )}
      <div className="detail-note">
        <h3>Observer notes</h3>
        <p>{row.notes || "No note recorded."}</p>
      </div>
      <div className="detail-source">
        <h3>Original source</h3>
        <p>
          {sourceURL ? (
            <a href={sourceURL} target="_blank" rel="noopener noreferrer">
              {row.source}
            </a>
          ) : (
            row.source
          )}
        </p>
        <p className="fine">
          Measurement ID: <span className="mono">{row.measurement_id}</span>
        </p>
      </div>
      <div className="button-row">
        <button onClick={onShow}>
          <Icon name="workspace" size={16} /> Show on image
        </button>
        <button
          onClick={() =>
            download(
              csv([row], OBSERVATION_FIELDS),
              "peer-selected-observation.csv",
            )
          }
        >
          <Icon name="export" size={16} /> Export record
        </button>
        <button
          className="danger-button"
          aria-label="Remove selected observation"
          onClick={() => onRemove(row.measurement_id)}
        >
          <Icon name="remove" size={16} /> Remove
        </button>
      </div>
      <p className="fine">
        A paired line ratio is not a segmented cell feature. Origin labels are
        recorded assertions, not independent proof of collection.
      </p>
    </section>
  );
}
