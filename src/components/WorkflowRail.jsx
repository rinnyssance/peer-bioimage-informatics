import React, { useEffect, useRef, useState } from "react";
import { observationOrigin } from "../core.js";
import { number } from "../browser-io.js";
import { Icon } from "./InterfaceElements.jsx";
import {
  preparedSpecimen,
  hasPreparedCalibration,
} from "../prepared-specimens.js";

export default function WorkflowRail({
  wb,
  onUpload,
  onMeasure,
  onRecords,
  segmentVisible,
  onSegment,
  onScientific,
  scientificTrigger,
}) {
  const { model } = wb;
  const [step, setStep] = useState("measure");
  useEffect(() => setStep("measure"), [model.image?.id]);
  const steps = [
    ["load", "Load image", Boolean(model.image), onUpload],
    [
      "calibrate",
      "Calibrate scale",
      model.scale !== null,
      () => {
        const field = document.getElementById("pixel-size");
        field?.focus();
        field?.scrollIntoView({ block: "center" });
      },
    ],
    ["measure", "Measure a structure", model.points.length === 2, onMeasure],
    [
      "record",
      "Record observation",
      model.rows.some((row) => observationOrigin(row) === "USER_OBSERVATION"),
      onRecords,
  segmentVisible,
    ],
  ];
  return (
    <aside className="workflow-rail" aria-label="Workflow and analysis tools">
      <section className="panel workflow-panel">
        <h2>Workspace</h2>
        <ol className="workflow-steps">
          {steps.map(([id, label, done, action], index) => (
            <li key={id}>
              <button
                aria-current={
                  (model.image ? step : "load") === id ? "step" : undefined
                }
                onClick={() => {
                  setStep(id);
                  action();
                }}
              >
                <span className="step-number">{index + 1}</span>
                <span>
                  {label}
                  {id === "calibrate" && <small>Optional in pixel units</small>}
                </span>
                {done && <Icon name="check" size={16} />}
              </button>
            </li>
          ))}
        </ol>
      </section>
      <section className="panel analysis-tools">
        <h2>Analysis tools</h2>
        <button className={segmentVisible ? "analysis-tool" : "analysis-tool active"} aria-pressed={!segmentVisible} onClick={onMeasure}>
          <Icon name="ruler" />
          Manual measure
        </button>
        <button
          className={segmentVisible ? "analysis-tool active" : "analysis-tool"}
          aria-pressed={segmentVisible}
          onClick={onSegment}
          disabled={!model.image || model.loading}
        >
          <Icon name="boundary" />
          Segment active image
        </button>
        <button
          ref={scientificTrigger}
          className="analysis-tool"
          onClick={onScientific}
          disabled={!model.image || model.loading}
        >
          <Icon name="boundary" />
          Scientific workflow
        </button>
      </section>
      <ActiveImage model={model} />
    </aside>
  );
}

function ActiveImage({ model }) {
  const { image, scale } = model;
  const prepared = preparedSpecimen(image?.id);
  const sourceScale = hasPreparedCalibration(prepared, scale, model.reference);
  const thumb = useRef(null);
  useEffect(() => {
    if (!model.bitmap) return;
    const ctx = thumb.current.getContext("2d");
    ctx.clearRect(0, 0, 64, 64);
    const ratio = Math.min(
      64 / model.bitmap.naturalWidth,
      64 / model.bitmap.naturalHeight,
    );
    ctx.drawImage(
      model.bitmap,
      (64 - model.bitmap.naturalWidth * ratio) / 2,
      (64 - model.bitmap.naturalHeight * ratio) / 2,
      model.bitmap.naturalWidth * ratio,
      model.bitmap.naturalHeight * ratio,
    );
  }, [model.bitmap]);
  return (
    <section className="panel source-panel">
      <div className="panel-heading">
        <h2>Active image</h2>
        <span className="badge" id="mode-badge">
          {image?.example
            ? "PUBLIC EXAMPLE"
            : prepared
              ? "PREPARED SLIDE"
              : "YOUR IMAGE"}
        </span>
      </div>
      <div className="active-image-card">
        <canvas
          ref={thumb}
          width={64}
          height={64}
          role="img"
          aria-label="Thumbnail of the active microscopy image"
        />
        <div>
          <h3 id="specimen-name">
            {image?.example
              ? "Human nuclei, DAPI"
              : image?.name || "No image loaded"}
          </h3>
          <p id="dimensions" className="mono">
            {image ? `${image.raster.width} × ${image.raster.height} px` : "—"}
          </p>
          <p>
            {image?.example
              ? "AI-prepared line example"
              : prepared
                ? prepared.modality
                : "Local image · user-supplied source"}
          </p>
        </div>
      </div>
      <p id="specimen-description" className="fine">
        {prepared ? (
          <>
            {prepared.source.author} ·{" "}
            <a href={prepared.source.url}>Image source</a> ·{" "}
            <a href={prepared.source.licenseUrl}>{prepared.source.license}</a>
          </>
        ) : image?.example ? (
          "Jason Moffat · CellProfiler ExampleHuman · CC0. Nuclei, not whole cells."
        ) : (
          "Retain the original image and record its source in your observation notes."
        )}
      </p>
      <p id="calibration-status" className="fine">
        {scale ? `${number(scale, 6)} µm/px` : "Pixels only"}
        {prepared &&
          ` · ${sourceScale ? "Verified source bar" : scale ? "User-calibrated" : "Uncalibrated"}`}
      </p>
      {prepared && scale && (
        <p className="fine">
          Raster span · {number(image.raster.width * scale, 1)} ×{" "}
          {number(image.raster.height * scale, 1)} µm
        </p>
      )}
      {prepared && (
        <details className="prepared-study">
          <summary>Specimen notes</summary>
          <dl>
            <dt>Tissue or object</dt>
            <dd>{prepared.tissue}</dd>
            <dt>Optical magnification</dt>
            <dd>{prepared.magnification || "Not documented"}</dd>
            <dt>Stain</dt>
            <dd>{prepared.stain || "Not documented"}</dd>
            <dt>Structures to look for</dt>
            <dd>{prepared.structures.join(", ")}</dd>
          </dl>
          <h3>Guided observation</h3>
          <p>Check focus and avoid clipped edges. Treat structures as possibilities. For experimental outlines, open Scientific workflow → Prepared specimen analysis profile and review its target before applying settings.</p>
          <p>{prepared.investigation.question}</p>
          <p>{prepared.investigation.activity}</p>
          <p>
            <a href={prepared.investigation.url}>
              {prepared.investigation.reading}
            </a>
          </p>
        </details>
      )}
      <div className="image-evidence">
        <p>
          {model.rows.length} line records ·{" "}
          {
            model.rows.filter(
              (row) => observationOrigin(row) === "USER_OBSERVATION",
            ).length
          }{" "}
          user-reported
        </p>
        <p>
          {
            model.rows.filter(
              (row) => observationOrigin(row) === "AI_PREPARED_EXAMPLE",
            ).length
          }{" "}
          AI-prepared ·{" "}
          {
            model.rows.filter(
              (row) => observationOrigin(row) === "IMPORTED_UNVERIFIED",
            ).length
          }{" "}
          unverified
        </p>
        <p>Line records are not detected cells.</p>
      </div>
    </section>
  );
}
