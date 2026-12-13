import React, { useEffect, useMemo, useRef, useState } from "react";
import WorkflowWorker from "../science/workflow.worker.js?worker&inline";
import { axisCalibration } from "../science/calibration.js";
import { checkDimensions, checkSettings, ENGINE_VERSION, SETTINGS, WORKFLOWS } from "../science/workflows.js";
import { preparedSpecimen } from "../prepared-specimens.js";
import { assetPath, download, number } from "../browser-io.js";
import { RELEASE_VERSION } from "../runtime-mode.js";
import ScientificObjects from "./ScientificObjects.jsx";
import ScientificValidation, { ResearchNotebook } from "./ScientificValidation.jsx";
import { readScientificSession, SCIENTIFIC_SESSION_LIMIT } from "../science/validation.js";
import { csv } from "../core.js";
import { specimenProfile } from "../science/specimen-profiles.js";
import { OBJECT_METHOD_VERSION } from "../science/objects.js";
import { GROUP_FEATURES } from "../science/grouping.js";
import { distribution } from "../science/object-statistics.js";
import { evidencePackage, mergeEvidence } from "../science/feature-evidence.js";
import FeatureEvidence from "./FeatureEvidence.jsx";

function RasterPreview({ view }) {
  const canvas = useRef(null);
  useEffect(() => {
    if (!view) return;
    const context = canvas.current.getContext("2d");
    context.putImageData(new ImageData(view.rgba, view.width, view.height), 0, 0);
  }, [view]);
  return view && (
    <figure>
      <figcaption>{view.name}</figcaption>
      <canvas ref={canvas} width={view.width} height={view.height} role="img" aria-label={view.name} />
    </figure>
  );
}

const entryDefaults = { mode: "workspace", x: "", y: "", unit: "um", method: "manual", source: "" };
const methodOptions = {
  manual: "Manual pixel spacing",
  scale_bar: "Known scale bar",
  stage_micrometer: "Stage micrometer",
  verified_metadata: "Verified image metadata",
};

function CalibrationControls({ entry, update, workspaceScale, disabled }) {
  return (
    <fieldset disabled={disabled}>
      <legend>Calibration</legend>
      <label>Scale source
        <select value={entry.mode} onChange={(event) => update("mode", event.target.value)}>
          <option value="workspace">{workspaceScale == null ? "Workspace (pixel units)" : "Workspace (isotropic)"}</option>
          <option value="pixels">Pixel units</option>
          <option value="axes">Independent axis spacing</option>
        </select>
      </label>
      {entry.mode === "axes" && (
        <>
          <div className="scientific-fields">
            <label>Horizontal pixel size<input type="number" min="0" step="any" value={entry.x} onChange={(e) => update("x", e.target.value)} /></label>
            <label>Vertical pixel size<input type="number" min="0" step="any" value={entry.y} onChange={(e) => update("y", e.target.value)} /></label>
            <label>Units<select value={entry.unit} onChange={(e) => update("unit", e.target.value)}>
              <option value="um">µm/px</option><option value="nm">nm/px</option>
            </select></label>
            <label>Evidence type<select value={entry.method} onChange={(e) => update("method", e.target.value)}>
              {Object.entries(methodOptions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
          </div>
          <label>Calibration evidence and microscope configuration
            <textarea value={entry.source} maxLength={1000} onChange={(e) => update("source", e.target.value)} />
          </label>
          <p>For scale bars or a stage micrometer, divide each known physical interval by its measured pixel length along that axis. For verified metadata, enter the recorded spacing for each axis.</p>
        </>
      )}
    </fieldset>
  );
}

export default function ScientificWorkflow({ image, scale, reference, onClose }) {
  const [config, setConfig] = useState(WORKFLOWS.objects);
  const [entry, setEntry] = useState(entryDefaults);
  const [result, setResult] = useState(null);
  const [selectedView, setSelectedView] = useState("Candidate labels");
  const [revision, setRevision] = useState(0);
  const [objectBusy, setObjectBusy] = useState(false);
  const [objectError, setObjectError] = useState("");
  const [annotation, setAnnotation] = useState({ edits: [], complete: false });
  const [notebook, setNotebook] = useState({});
  const [validation, setValidation] = useState([]);
  const [restore, setRestore] = useState(null);
  const [exportMap, setExportMap] = useState("automatic");
  const [appliedProfile, setAppliedProfile] = useState(null);
  const [evidenceRecords, setEvidenceRecords] = useState([]);
  const evidenceRef = useRef(evidenceRecords);
  useEffect(() => { evidenceRef.current = evidenceRecords; }, [evidenceRecords]);
  const profile = useMemo(() => specimenProfile(image), [image]);
  const validationRequest = useRef(null);
  const sessionRequest = useRef(null);
  const objectWorker = useRef(null);
  const heading = useRef(null);
  useEffect(() => heading.current.focus(), []);
  const pinnedSetup = result?.revision === revision && result.details?.editCount ? result.setup : null;
  const proposedSetup = useMemo(() => {
    try {
      checkDimensions(image.raster);
      const settings = checkSettings(config);
      const identity = { imageId: image.id, checksum: image.raster.sha256 };
      let calibration = null;
      if (entry.mode === "axes") calibration = axisCalibration({
        ...identity, ...entry, x: entry.x === "" ? NaN : Number(entry.x), y: entry.y === "" ? NaN : Number(entry.y),
      });
      if (entry.mode === "workspace" && scale != null) calibration = {
        ...axisCalibration({ ...identity, x: scale, y: scale, unit: "um", method: "manual",
          source: reference?.source?.trim() || "Image-specific Workspace calibration" }),
        method: reference?.method || "reference_line",
        workspace_reference: reference,
      };
      return { config: settings, calibration: restore ? restore.calibration : calibration };
    } catch (error) {
      return { error: error.message };
    }
  }, [image, config, entry, scale, reference, restore]);
  const setup = pinnedSetup ?? proposedSetup;

  useEffect(() => {
    setObjectBusy(false);
    setObjectError("");
    if (setup.error) return;
    let worker;
    const timer = setTimeout(() => {
      try {
        worker = new WorkflowWorker();
        objectWorker.current = worker;
        worker.onmessage = ({ data }) => {
          if (data.type === "result") {
            setResult({ setup, revision, ...data, timestamp: new Date().toISOString() });
            if (data.restored) {
              setAnnotation(restore.annotation);
              setNotebook(restore.notebook);
              try {
                setEvidenceRecords(mergeEvidence(evidenceRef.current, evidencePackage(restore.evidence ?? [])));
              } catch (error) {
                setObjectError(error.message);
              }
              setValidation([]);
            }
            if (!data.details) worker.terminate();
            return;
          }
          setObjectBusy(false);
          if (data.type === "objects") {
            setResult((previous) => ({ ...previous, details: data.details }));
          } else if (data.type === "object-error") {
            setObjectError(data.error);
          } else if (data.type === "validation") {
            if (validationRequest.current === true)
              setValidation((previous) => [...previous.slice(-3), data]);
            validationRequest.current = null;
          } else if (data.type === "session-export" && sessionRequest.current) {
            const { type, ...payload } = data;
            download(JSON.stringify({ ...sessionRequest.current, ...payload }),
              "peer-scientific-session.json", "application/json");
            sessionRequest.current = null;
          } else if (data.type === "mask-png") {
            download(data.blob, `peer-${data.map}-labels.png`, "image/png");
          } else if (data.type === "label-export") {
            const { type, ...payload } = data;
            const content = {
              schema: "peer-object-labels", version: 1, image_id: image.id,
              raster_sha256: image.raster.sha256, config: setup.config, calibration: setup.calibration,
              ...payload,
            };
            download(JSON.stringify(content), "peer-object-labels.json", "application/json");
          }
        };
        worker.onerror = () => {
          const message = "The analysis worker stopped. Try a smaller image or reopen the workflow.";
          setObjectBusy(false);
          setResult({ setup, revision, error: message });
          worker.terminate();
        };
        worker.postMessage({ type: "run", image, ...setup, restore });
      } catch (error) {
        worker?.terminate();
        setResult({ setup, revision, error: error.message });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      worker?.terminate();
      objectWorker.current = null;
    };
  }, [image, setup, revision, restore]);

  function sendObjectCommand(command) {
    if (!objectWorker.current || objectBusy) return;
    setObjectError("");
    setObjectBusy(true);
    objectWorker.current.postMessage(command);
  }

  const current = result?.setup === setup && result.revision === revision ? result : null;
  const locked = objectBusy || (current?.details?.editCount ?? 0) > 0;
  const report = current?.report;
  const views = current?.views ?? [];
  const selected = views.find((view) => view.name === selectedView) ??
    views.find((view) => view.name === "Candidate labels");
  function applyProfile() {
    setRestore(null);
    setAppliedProfile({ id: profile.id, version: profile.version });
    setConfig(profile.settings);
    setSelectedView("Analysis input");
  }
  function importedProfile(record) {
    return record && record.id === profile?.id && record.version === profile.version ? record : null;
  }
  function changeConfig(next) {
    setRestore(null);
    setConfig(next);
  }
  const update = (key, value) => changeConfig((previous) => ({ ...previous, [key]: value }));

  async function importScientific(file, session) {
    if (!file) return;
    try {
      if (file.size > (session ? SCIENTIFIC_SESSION_LIMIT : 256 * 1024))
        throw new Error("The selected file exceeds this import's size limit.");
      const text = await file.text();
      if (session) {
        const saved = readScientificSession(text, image, ENGINE_VERSION);
        const imported = checkSettings(saved.config);
        const restoredEvidence = mergeEvidence([], saved.feature_evidence ?? evidencePackage([])).filter((record) =>
          record.source.raster_sha256 === image.raster.sha256);
        mergeEvidence(evidenceRecords, evidencePackage(restoredEvidence));
        setRestore({ calibration: saved.calibration, edits: saved.edits, label_checksums: saved.label_checksums,
          annotation: saved.annotation, notebook: saved.notebook, evidence: restoredEvidence });
        setAppliedProfile(importedProfile(saved.starting_profile));
        setConfig(imported);
      } else {
        const saved = JSON.parse(text);
        if (saved?.schema !== "peer-scientific-workflow" || saved.version !== 1)
          throw new Error("Choose a version 1 scientific workflow file.");
        changeConfig(checkSettings(saved.config));
        setAppliedProfile(importedProfile(saved.starting_profile));
      }
      setRevision((value) => value + 1);
      setObjectError("");
    } catch (error) {
      setObjectError(error.message);
    }
  }

  function exportSession() {
    sessionRequest.current = {
      schema: "peer-scientific-session", version: 1, image,
      config: setup.config, calibration: setup.calibration, report: methodsDocument(),
      annotation, notebook, objects: current.details.objects, starting_profile: appliedProfile,
      feature_evidence: evidencePackage(evidenceRecords.filter((record) => record.source.raster_sha256 === image.raster.sha256)),
      validation: validation.map(({ metrics, config }) => ({ metrics, config })),
    };
    sendObjectCommand({ type: "export-session", annotation });
  }

  function exportValidation() {
    const scores = validation.map(({ metrics, config }, index) => ({
      comparison: index + 1, image_sha256: image.raster.sha256,
      config: JSON.stringify(config), ...metrics,
    }));
    const fields = ["comparison", "image_sha256", "method", "threshold", "tp", "fp", "fn", "precision", "recall",
      "f1", "absolute_count_error", "relative_count_error", "pixel_iou", "pixel_dice", "config"];
    download(csv(scores, fields), "peer-validation.csv");
  }
  function field(key) {
    const setting = SETTINGS[key];
    if (setting.type === "boolean") return (
      <label key={key}><input type="checkbox" disabled={locked} checked={config[key]} onChange={(e) => update(key, e.target.checked)} /> {setting.label}</label>
    );
    if (setting.type === "choice") return (
      <label key={key}>{setting.label}<select aria-label={setting.label} disabled={locked} value={config[key]} onChange={(e) => {
        const value = e.target.value;
        if (key === "workflow") {
          changeConfig(WORKFLOWS[value]);
          setAppliedProfile(null);
          setSelectedView(value === "rim" ? "Boundary band" : "Candidate labels");
        } else update(key, key === "connectivity" ? Number(value) : value);
      }}>
        {Object.entries(setting.choices).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    );
    return (
      <label key={key}>{setting.label}<input type="number" disabled={locked} min={setting.min} max={setting.max} step={setting.step}
        value={config[key]} onChange={(e) => update(key, e.target.value === "" ? "" : e.target.valueAsNumber)} /></label>
    );
  }

  function methodsDocument() {
    const prepared = preparedSpecimen(image.id);
    const steps = report.steps.map(({ id, version, parameters }) =>
      id + " v" + version + " " + JSON.stringify(parameters)).join("; ");
    return {
      schema: "peer-scientific-methods", version: 1, peer_version: RELEASE_VERSION,
      processed_at: current.timestamp,
      source: { image_id: image.id, image_name: image.name, encoded_sha256: image.encoded_sha256,
        raster: image.raster, attribution: image.source ?? null, prepared_specimen: prepared?.id ?? null,
        imaging_modality: prepared?.modality ?? null },
      ...report,
      starting_profile: appliedProfile,
      validation_status: validation.length ? "Experimental; see saved reference comparisons" : "Experimental; no reference annotations used",
      methods: "The versioned steps were applied to the verified native-resolution browser RGBA8 raster. " +
        "Intensity was measured on the selected original channel in decoded digital numbers. " +
        "Preview resizing is for display. Candidate labels and boundary bands need biological review. " + steps,
    };

  }

  const labelTargets = useMemo(() => {
    if (!report) return [];
    const source = { kind: "still", acquisition_id: image.id, raster_sha256: image.raster.sha256,
      condition: profile?.specimen.modality };
    const eligible = (current.details?.objects ?? []).filter(({ excluded, uncertain }) => !excluded && !uncertain);
    const imageFeatures = { automatic_candidate_count: report.candidate_count,
      ...(current.details ? { review_eligible_candidate_count: eligible.length } : {}) };
    for (const key of Object.keys(GROUP_FEATURES)) {
      const stats = distribution(eligible.map((row) => row[key]));
      if (stats) imageFeatures["median_" + key] = stats.median;
    }
    return [
      { scope: "image", target_id: image.id.slice(0, 100), title: image.name,
        source, run_id: current.timestamp, feature_method: OBJECT_METHOD_VERSION + "+image-median-1", features: imageFeatures },
      ...eligible.map((row) => ({
        scope: "object", target_id: String(row.id), title: "Object " + String(row.id).padStart(3, "0"),
        source, run_id: current.timestamp + "/edits:" + current.details.editCount, feature_method: OBJECT_METHOD_VERSION,
        features: Object.fromEntries(Object.entries(row).filter(([key, value]) => key !== "id" && Number.isFinite(value))),
      })),
    ];
  }, [report, current, image, profile]);

  return (
    <section className="panel scientific-workflow" aria-labelledby="scientific-workflow-heading">
      <div className="stage-top">
        <h2 id="scientific-workflow-heading" ref={heading} tabIndex={-1}>Scientific workflow</h2>
        <button onClick={() => {
          if (!current?.details?.editCount || window.confirm("Close this run and discard its corrections? Export them first if needed.")) onClose();
        }}>Close workflow</button>
      </div>
      <p>Find and outline structures. Start with General candidates or a prepared profile. Results update automatically. Compare outlines with the original before interpreting counts.</p>
      <details>
        <summary>How to choose settings</summary>
        <p>Choose the channel with the clearest boundaries. Polarity selects objects lighter or darker than their surroundings. Otsu picks one intensity threshold, adaptive uses local neighborhoods and manual lets you set the cutoff.</p>
        <p>Adaptive radius sets neighborhood size and offset shifts the cutoff. A wider boundary band includes more pixels around the mask.</p>
        <p>Gaussian smoothing reduces noise but blurs edges. Median filtering suppresses isolated spots. Larger radii affect wider areas. Background correction estimates uneven lighting over the selected radius.</p>
        <p>Contrast stretching expands the intensity range. Equalization adjusts contrast within tiles. Clipping limits amplification. Sharpening increases edge contrast at the selected scale and can amplify noise.</p>
        <p>Morphology refines boundaries. Erosion shrinks regions, dilation expands them, opening removes narrow connections and closing bridges gaps. Radius controls the reach. Filling holes includes enclosed gaps.</p>
        <p>Eight neighbors joins diagonal pixels. Watershed uses interior markers to split touching objects. Larger distance fractions restrict markers to deeper interiors.</p>
        <p>Area limits exclude small debris or large merged regions but may also remove real structures. Exclude edge objects to omit clipped shapes. Review corrections before changing settings.</p>
      </details>
      {profile && <details className="scientific-object-panel">
        <summary>Prepared specimen analysis profile</summary>
        <p>{profile.specimen.name} · {profile.category}</p>
        <dl className="scientific-fields">
          <div><dt>Biological classification</dt><dd>{profile.specimen.organismGroup}{profile.specimen.scientificName && " · " + profile.specimen.scientificName}</dd></div>
          <div><dt>Imaging modality</dt><dd>{profile.specimen.modality}</dd></div>
          <div><dt>Tissue or target</dt><dd>{profile.specimen.tissue}</dd></div>
        </dl>
        <p>{profile.target}</p>
        <p>{profile.review}</p>
        <p><a href={profile.specimen.investigation.url} target="_blank" rel="noopener">{profile.specimen.investigation.reading}</a></p>
        <button disabled={locked} onClick={applyProfile}>Apply prepared field starting settings</button>
        {appliedProfile && <p>Prepared starting settings applied. You can adjust the workflow parameters below.</p>}
      </details>}
      <div className="scientific-fields">{["workflow", "channel", "threshold", "polarity"].map(field)}</div>
      <p>Inspect candidate structures against the original. Boundary bands are experimental geometric regions around selected masks.</p>
      <div className="scientific-fields">
        {config.threshold === "manual" && field("value")}
        {config.threshold === "adaptive" && ["adaptiveRadius", "offset"].map(field)}
        {config.workflow === "rim" && field("rimRadius")}
      </div>
      <details>
        <summary>Advanced parameters</summary>
        <button disabled={locked} onClick={() => {
          setAppliedProfile(null);
          changeConfig(WORKFLOWS.objects);
          setSelectedView("Candidate labels");
        }}>Reset analysis parameters</button>
        {locked && <p>Settings are locked during object updates or while corrections exist. Export corrections before starting over.</p>}
        <p><a href={assetPath("docs/ALGORITHMS.md")} target="_blank" rel="noopener">Algorithm parameters and limitations</a></p>
        <fieldset>
          <legend>Preprocessing</legend>
          <div className="scientific-fields">
            {["sigma", "medianRadius", "background"].map(field)}
            {config.background !== "none" && field("backgroundRadius")}
            {field("contrast")}
            {config.contrast === "equalize" && ["tile", "clip"].map(field)}
            {field("sharpen")}
            {config.sharpen > 0 && field("sharpenSigma")}
          </div>
        </fieldset>
        <fieldset>
          <legend>Morphology and object separation</legend>
          <div className="scientific-fields">
            {field("morphology")}
            {config.morphology !== "none" && field("radius")}
            {["fill", "connectivity", "separation"].map(field)}
            {config.separation === "watershed" && field("coreFraction")}
            {["minArea", "maxArea", "excludeEdge"].map(field)}
          </div>
        </fieldset>
        <CalibrationControls entry={entry} workspaceScale={scale} disabled={locked} update={(key, value) => {
          setRestore(null);
          setEntry((previous) => ({ ...previous, [key]: value }));
        }} />
      </details>
      <p role="status">{setup.error || current?.error || (report
        ? report.candidate_count + " candidate regions · " + report.width + " × " + report.height + " px"
        : "Updating analysis…")}</p>
      {report && <p>{report.candidate_count === 0
        ? "No candidates found. Check focus, try the opposite polarity or adjust threshold and area limits."
        : "Experimental automatic regions may include debris or merged structures. Use Quantitative object review where available. Counts do not establish cell identity."}</p>}
      {objectError && <p role="alert">{objectError}</p>}
      {current?.restored && <p role="status">Session rerun verified both original and corrected label checksums.</p>}
      <div className="scientific-commands">
        <button disabled={Boolean(setup.error)} onClick={() => download(JSON.stringify({
          schema: "peer-scientific-workflow", version: 1, engine: ENGINE_VERSION, config: setup.config, starting_profile: appliedProfile,
        }, null, 2), "peer-workflow.json", "application/json")}>Export workflow</button>
        <label>Open workflow<input type="file" accept=".json" disabled={locked} onChange={(e) => {
          void importScientific(e.target.files?.[0], false); e.target.value = "";
        }} /></label>
        <label>Restore session for this image<input type="file" accept=".json" disabled={locked} onChange={(e) => {
          void importScientific(e.target.files?.[0], true); e.target.value = "";
        }} /></label>
        <button disabled={!current?.details || objectBusy} onClick={exportSession}>Export scientific session</button>
        <label>Label map<select aria-label="Label map" value={exportMap} onChange={(e) => setExportMap(e.target.value)}>
          <option value="automatic">Automatic labels</option>
          <option value="corrected">Corrected labels</option>
          <option value="reference" disabled={!annotation.complete}>Manual reference</option>
        </select></label>
        <button disabled={!current?.details || objectBusy || exportMap === "reference" && !annotation.complete}
          onClick={() => sendObjectCommand({ type: "export-mask-png", map: exportMap, annotation })}>Export label PNG</button>
      </div>
      <ResearchNotebook values={notebook} onChange={setNotebook} />
      <FeatureEvidence targets={labelTargets} records={evidenceRecords} onRecords={setEvidenceRecords} />
      <ScientificValidation image={image} annotation={annotation} cases={validation}
        onAnnotation={(value) => { validationRequest.current = null; setValidation([]); setAnnotation(value); }}
        canValidate={Boolean(current?.details)} busy={objectBusy} onValidate={(threshold) => {
          validationRequest.current = true;
          sendObjectCommand({ type: "validate", threshold, annotation });
        }} onExport={exportValidation} />
      {report && (
        <>
          <label>Compare with original
            <select aria-label="Compare with original" value={selected?.name} onChange={(event) => setSelectedView(event.target.value)}>
              {views.slice(1).map((view) => <option key={view.name}>{view.name}</option>)}
            </select>
          </label>
          <div className="scientific-comparison">
            <RasterPreview view={views[0]} />
            <RasterPreview view={selected} />
          </div>
          <dl className="scientific-fields">
            <div><dt>{report.measurement_region} area</dt><dd>{number(report.area_px2)} px²
              {report.area_um2 != null && <> · {number(report.area_um2)} µm²</>}</dd></div>
            <div><dt>Original-channel mean</dt><dd>{report.mean_dn == null ? "—" : number(report.mean_dn) + " DN"}</dd></div>
            <div><dt>Image focus proxy</dt><dd>{report.quality.laplacian_mean_square_dn2 == null ? "—" : number(report.quality.laplacian_mean_square_dn2) + " DN²"}</dd></div>
            <div><dt>Image noise proxy</dt><dd>{report.quality.noise_proxy_dn == null ? "—" : number(report.quality.noise_proxy_dn) + " DN"}</dd></div>
          </dl>
          <button onClick={() => download(JSON.stringify(methodsDocument(), null, 2),
            "peer-scientific-methods.json", "application/json")}>Export methods and results JSON</button>
          {current.details && (
            <details className="scientific-object-panel">
              <summary>Quantitative object review</summary>
              <p>Compare each outline with the source. The centroid is the geometric center of the region. Circularity near 1 indicates a round shape. Check calibration before comparing physical areas.</p>
              {current.details.editCount > 0 && <div className="scientific-commands">
                <p>Processing settings are locked while this run has manual corrections.</p>
                <button disabled={objectBusy} onClick={() => {
                  if (window.confirm("Start a new run and discard these corrections? Export them first if needed."))
                    { setRestore(null); setRevision((value) => value + 1); }
                }}>Start a new run</button>
              </div>}
              <ScientificObjects image={image} details={current.details} timestamp={current.timestamp}
                calibration={setup.calibration} config={setup.config}
                busy={objectBusy} error={objectError} send={sendObjectCommand} />
            </details>
          )}
          {current.detailLimit && <p>For object measurements and corrections, refine segmentation to at most {current.detailLimit} candidates.</p>}
        </>
      )}
    </section>
  );
}
