import React from "react";
import { distance } from "../core.js";
import { number } from "../browser-io.js";

// Values remain strings while editing; scientific validators handle conversion
// only when the user explicitly applies calibration/endpoints or saves a row.
function Field({
  id,
  label,
  form,
  onChange,
  children,
  multiline,
  ...inputProps
}) {
  const props = {
    id,
    value: form[id],
    onChange: (event) => onChange(id, event.target.value),
    ...inputProps,
  };
  return (
    <label>
      {label}
      {children ? (
        <select {...props}>{children}</select>
      ) : multiline ? (
        <textarea {...props} rows={3} />
      ) : (
        <input {...props} />
      )}
    </label>
  );
}

export function CalibrationPanel({
  model,
  onField,
  onPixelSize,
  onReference,
  onClear,
}) {
  const { form, scale, reference, image, loading } = model;
  const label = scale ? `${number(scale, 6)} µm/px` : "Pixels only";
  return (
    <section
      className="panel calibration-panel"
      aria-label="Physical calibration"
    >
      <div className="panel-heading">
        <h2>Calibration</h2>
        <span className="badge" id="scale-badge">
          {scale ? "SCALE ASSIGNED" : "PIXELS ONLY"}
        </span>
      </div>
      <p id="active-scale-description">
        {scale
          ? `Active: ${label}. ${reference?.source || "User-supplied scale; source not recorded."}`
          : "No physical scale yet. Measurements use pixels. Enter the known size of one pixel for this image or calibrate with a reference line. Zoom does not set scale."}
      </p>
      <div className="pixel-size-row">
        <Field
          id="pixel-size"
          label="Pixel size"
          form={form}
          onChange={onField}
          type="number"
          min="0"
          step="any"
          placeholder="e.g. 0.5"
          aria-describedby="pixel-size-help"
        />
        <Field
          id="pixel-size-unit"
          label="Units"
          form={form}
          onChange={onField}
        >
          <option value="um">µm / pixel</option>
          <option value="nm">nm / pixel</option>
        </Field>
      </div>
      <div className="full-label">
        <Field
          id="calibration-source"
          label={
            <>
              Calibration source <span className="optional">Optional note</span>
            </>
          }
          form={form}
          onChange={onField}
          maxLength={300}
          placeholder="Image metadata, scale bar, or reference"
        />
      </div>
      <div className="button-row">
        <button
          id="apply-pixel-size"
          className="primary"
          onClick={onPixelSize}
          disabled={!image || loading}
        >
          Apply pixel size
        </button>
        <button
          id="clear-calibration"
          onClick={onClear}
          disabled={!image || loading}
        >
          Use pixels only
        </button>
      </div>
      <p id="pixel-size-help" className="fine">
        Use metadata for this exact image. Magnification alone is not
        calibration.
      </p>
      <details>
        <summary>Calibrate using a reference line</summary>
        <p>
          Select a line across a known reference, then enter its physical
          length.
        </p>
        <div className="full-label">
          <Field
            id="known-length"
            label="Known reference length (µm)"
            form={form}
            onChange={onField}
            type="number"
            min="0"
            step="any"
            placeholder="Enter a known length"
          />
        </div>
        <button
          id="set-calibration"
          onClick={onReference}
          disabled={!image || loading}
        >
          Use selected line
        </button>
      </details>
      <p className="fine">
        Saved observations retain their original scale and reference.
      </p>
    </section>
  );
}

export function ObservationInspector({
  model,
  onField,
  onApplyPoints,
  onSave,
}) {
  const { form, points, scale, loading } = model;
  let d = null;
  if (points.length === 2) {
    try {
      d = distance(...points);
    } catch {
      /* Pending invalid selections cannot be saved. */
    }
  }
  return (
    <section className="panel measurement-panel">
      <div className="panel-label">
        CALIPER READOUT <span className="badge">ORIGINAL PIXELS</span>
      </div>
      <div className="readout">
        <output id="distance-readout">
          {d === null ? "—" : number(scale ? d * scale : d)}
        </output>
        <span id="distance-unit">{scale ? "µm" : "px"}</span>
      </div>
      <p id="selection-state">
        {d === null
          ? points.length
            ? "Now select the second endpoint."
            : "Choose two points on the image."
          : `${number(d, 3)} original pixels · ready to record`}
      </p>
      <div className="form-grid">
        <Field
          id="sample-id"
          label="Sample ID"
          form={form}
          onChange={onField}
          maxLength={100}
        />
        <Field
          id="cell-id"
          label="Object ID"
          form={form}
          onChange={onField}
          maxLength={100}
        />
        <Field
          id="measurement-type"
          label="Measurement"
          form={form}
          onChange={onField}
        >
          <option value="LENGTH">Length</option>
          <option value="WIDTH">Width</option>
        </Field>
        <Field
          id="observer"
          label="Observer ID"
          form={form}
          onChange={onField}
          maxLength={100}
          placeholder="Your name or ID"
          autoComplete="off"
        />
      </div>
      <details className="coordinates-detail">
        <summary>Enter endpoints with the keyboard</summary>
        <div className="form-grid coordinates">
          {["x1", "y1", "x2", "y2"].map((id) => (
            <Field
              key={id}
              id={id}
              label={id.toUpperCase() + " (px)"}
              form={form}
              onChange={onField}
              type="number"
              min="0"
              step="any"
            />
          ))}
        </div>
        <button id="apply-points" onClick={onApplyPoints} disabled={loading}>
          Apply endpoints
        </button>
      </details>
      <div className="full-label">
        <Field
          id="notes"
          multiline
          label="Observation note"
          form={form}
          onChange={onField}
          maxLength={500}
          placeholder="Boundary quality, ambiguity, or exclusions"
        />
      </div>
      <button
        id="save-measurement"
        className="primary full-width"
        onClick={onSave}
        disabled={d === null || loading}
      >
        Save measurement
      </button>
    </section>
  );
}
