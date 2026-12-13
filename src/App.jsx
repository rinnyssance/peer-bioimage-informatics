import FirstSession from "./components/FirstSession.jsx";
import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, Link } from "react-router-dom";
import { usePeerWorkbench } from "./hooks/usePeerWorkbench.js";
import ResearchLayout from "./components/ResearchLayout.jsx";
import WorkflowRail from "./components/WorkflowRail.jsx";
import SpecimenCanvas from "./components/SpecimenCanvas.jsx";
import {
  CalibrationPanel,
  ObservationInspector,
} from "./components/MeasurementControls.jsx";
import ObservationTable from "./components/ObservationTable.jsx";
import ObservationDetails from "./components/ObservationDetails.jsx";
import ObservationRecords from "./components/ObservationRecords.jsx";
import DraftRecoveryPanel from "./components/DraftRecoveryPanel.jsx";
import SessionControls from "./components/SessionControls.jsx";
import ResearchData from "./components/ResearchData.jsx";
import MeasurementGuidance from "./components/MeasurementGuidance.jsx";
import Sources from "./components/Sources.jsx";
import SpecimenArchive from "./components/SpecimenArchive.jsx";
import LiveLab from "./components/LiveLab.jsx";
import CellSegmentation from "./components/CellSegmentation.jsx";
import SpecimenLibrary from "./components/SpecimenLibrary.jsx";
import ImageAdjustments from "./components/ImageAdjustments.jsx";
import IntensityHistogram from "./components/IntensityHistogram.jsx";
import { DEFAULT_RECIPE, displayFilter } from "./display-recipe.js";
import { download, readDataURL } from "./browser-io.js";
import { sha256 } from "./session.js";
import { RELEASE_VERSION } from "./runtime-mode.js";
import { Tabs } from "./components/InterfaceElements.jsx";
import Sketchbook from "./components/Sketchbook.jsx";
import {
  CreativeLab,
  PilotFeedback,
  SpecimenReference,
  useCreativeDisplay,
} from "./components/CreativePilot.jsx";
import { readSketch, useSketch } from "./sketch.js";

const ScientificWorkflow = lazy(() => import("./components/ScientificWorkflow.jsx"));

export default function App() {
  const navigate = useNavigate(),
    { pathname, state: locationState } = useLocation();
  const active = pathname.slice(1) || "workspace";
  const [liveVisited, setLiveVisited] = useState(false);
  const [libraryRecording, setLibraryRecording] = useState(null);
  const [savingSpecimen, setSavingSpecimen] = useState(false);
  const [segmentOpen, setSegmentOpen] = useState(false);
  const [scientificImage, setScientificImage] = useState(null);
  const scientificTrigger = useRef(null);
  const [segmentImage, setSegmentImage] = useState(null);
  const [segmentViewport, setSegmentViewport] = useState(null);
  const [segmentResults, setSegmentResults] = useState(null);
  const [segmentExport, setSegmentExport] = useState(null);
  const [comparison, setComparison] = useState("processed");
  const [resultsHeight, setResultsHeight] = useState(185);
  const [workspaceSketch, setWorkspaceSketch] = useState(false);
  const [analysisSketch, setAnalysisSketch] = useState(false);
  const [savedSketch, setSavedSketch] = useState(null);
  const sketch = useSketch();
  const creative = useCreativeDisplay();
  useEffect(() => {
    if (active === "live") setLiveVisited(true);
  }, [active]);
  const wb = usePeerWorkbench(() =>
      navigate(
        active === "creative" ||
          (active === "specimens" && locationState?.returnTo === "creative")
          ? "/creative"
          : "/workspace",
      ),
    ),
    { model } = wb;
  const specimenReference = model.image
    ? {
        kind: "specimen",
        name: model.image.name,
        sha256: model.image.encoded_sha256,
      }
    : null;
  const sketchReference = savedSketch
    ? savedSketch.reference
    : specimenReference;
  const sketchImage =
    savedSketch && sketchReference?.sha256 !== specimenReference?.sha256
      ? null
      : model.image;
  const imageFile = useRef(null),
    sessionFile = useRef(null);
  const [selectedId, setSelectedId] = useState(null),
    [inspectorTab, setInspectorTab] = useState("measure");
  const [canvasTool, setCanvasTool] = useState("measure"),
    [viewRequest, setViewRequest] = useState(0);
  const selected =
    model.rows.find((row) => row.measurement_id === selectedId) || null;
  const segmentMounted =
    Boolean(model.image) && segmentImage === model.imageLoadId;
  const segmentVisible = segmentMounted && segmentOpen;
  useEffect(() => {
    setSelectedId(null);
    setInspectorTab("measure");
    setCanvasTool("measure");
    setComparison("processed");
    setSegmentOpen(false);
  }, [model.imageLoadId]);
  const chooseImage = () => imageFile.current.click(),
    chooseSession = () => sessionFile.current.click();
  const receiveFile = (handler) => (event) => {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = "";
    if (file) handler(file);
  };
  const inspect = (id) => {
    setSelectedId(id);
    setInspectorTab("record");
  };
  const showSelected = () => {
    setSegmentOpen(false);
    navigate("/workspace");
    setInspectorTab("record");
    setViewRequest((current) => current + 1);
  };
  const measure = () => {
    setSegmentOpen(false);
    setCanvasTool("measure");
    setInspectorTab("measure");
    requestAnimationFrame(() =>
      document.getElementById("image-canvas")?.focus(),
    );
  };
  const newLine = () => {
    setSelectedId(null);
    setInspectorTab("measure");
    setCanvasTool("measure");
    wb.clearPoints();
  };
  const point = (value) => {
    setSelectedId(null);
    setInspectorTab("measure");
    wb.selectPoint(value);
  };
  const recipe = model.displayRecipe ?? DEFAULT_RECIPE;
  async function exportDerivative() {
    try {
      const { bitmap, image } = model;
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.naturalWidth;
      canvas.height = bitmap.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.filter = displayFilter(recipe);
      ctx.drawImage(bitmap, 0, 0);
      const blob = await new Promise((resolve, reject) =>
        canvas.toBlob(
          (value) =>
            value ? resolve(value) : reject(new Error("Could not encode PNG.")),
          "image/png",
        ),
      );
      const derivative = {
        version: 1,
        purpose: "Display derivative",
        software: `Peer ${RELEASE_VERSION} · Canvas 2D`,
        source_id: image.id,
        source_sha256: image.encoded_sha256,
        operations: [
          "brightness",
          "contrast",
          "saturation",
          "grayscale",
          "invert",
        ],
        recipe,
        sha256: await sha256(await blob.arrayBuffer()),
        png: await readDataURL(blob),
      };
      download(
        JSON.stringify(derivative, null, 2),
        "peer-display-derivative.json",
        "application/json",
      );
    } catch (error) {
      wb.announce(
        "Could not export the display derivative: " + error.message,
        true,
      );
    }
  }
  return (
    <>
      {(pathname === "/" ||
        ![
          "workspace",
          "live",
          "observations",
          "measurements",
          "specimens",
          "protocol",
          "sources",
          "creative",
          "sketchbook",
          "export",
          "feedback",
        ].includes(active)) && <Navigate to="/workspace" replace />}
      <ResearchLayout
        model={model}
        notice={model.notice}
        onSave={wb.saveSession}
        onOpen={chooseSession}
        recovery={
          <DraftRecoveryPanel
            recovery={model.recovery}
            onRecover={wb.recoverDraft}
            onDiscard={wb.discardDraft}
          />
        }
      >
        <section
          id="workspace"
          className="view"
          hidden={active !== "workspace"}
          style={{ "--workspace-results-height": `${resultsHeight}px` }}
        >
          <div className="page-heading workspace-heading">
            <div>
              <h1>Research Workspace</h1>
            </div>
            <div className="heading-actions">
              <FirstSession wb={wb} upload={chooseImage} />
              <SessionControls
                onOpen={chooseSession}
                onUpload={chooseImage}
                busy={model.loading}
              />
              <Link className="button" to="/specimens">
                From Library
              </Link>
              <button
                aria-pressed={workspaceSketch}
                onClick={() => setWorkspaceSketch((open) => !open)}
              >
                Sketchbook
              </button>
              <button
                onClick={() => setSavingSpecimen(true)}
                disabled={!model.bitmap || model.loading}
              >
                Save to Library
              </button>
            </div>
          </div>
          {active === "workspace" && model.image && scientificImage === model.imageLoadId && (
            <Suspense fallback={<p role="status">Loading scientific workflow…</p>}>
              <ScientificWorkflow
                key={scientificImage}
                image={model.image}
                scale={model.scale}
                reference={model.reference}
                onClose={() => {
                  setScientificImage(null);
                  scientificTrigger.current?.focus();
                }}
              />
            </Suspense>
          )}
          <div className="workspace-grid">
            <SpecimenCanvas
              model={model}
              active={active === "workspace" && !segmentVisible}
              hidden={segmentVisible}
              onPoint={point}
              onUndo={wb.undoPoint}
              onClear={newLine}
              selectedId={selected?.measurement_id}
              viewRequest={viewRequest}
              tool={canvasTool}
              onTool={setCanvasTool}
              announce={wb.announce}
              filter={
                comparison === "original" ? "none" : displayFilter(recipe)
              }
              split={comparison === "split"}
            />
            <div className="canvas-column" hidden={!segmentVisible}>
              <section className="panel stage-panel">
                <div className="stage-top">
                  <strong>Segmentation viewport</strong>
                  <button onClick={measure}>Return to measurements</button>
                </div>
                <div
                  className="image-stage workspace-seg-stage"
                  ref={setSegmentViewport}
                />
              </section>
            </div>
            <WorkflowRail
              wb={wb}
              onUpload={chooseImage}
              onMeasure={measure}
              segmentVisible={segmentVisible}
              onRecords={() => {
                if (model.points.length !== 2) return navigate("/observations");
                setInspectorTab("measure");
                requestAnimationFrame(() => document.getElementById("observer")?.focus());
              }}
              scientificTrigger={scientificTrigger}
              onScientific={() => setScientificImage(model.imageLoadId)}
              onSegment={() => {
                setSegmentImage(model.imageLoadId);
                setSegmentOpen(true);
              }}
            />
            <aside
              className="inspector"
              aria-label="Segmentation controls"
              hidden={!segmentVisible || workspaceSketch}
            >
              {segmentMounted && (
                <CellSegmentation
                  key={model.imageLoadId}
                  active={active === "workspace" && segmentVisible}
                  workspaceImage={model.image}
                  workspaceCalibration={
                    model.scale == null
                      ? null
                      : {
                          um_per_px: model.scale,
                          reference:
                            model.reference?.source ||
                            model.reference?.method ||
                            "Imported session scale",
                          calibration_id: model.calibrationId,
                          provenance: model.reference,
                        }
                  }
                  slots={{
                    visible: segmentVisible,
                    viewport: segmentViewport,
                    measurements: segmentResults,
                    exports: segmentExport,
                  }}
                  idPrefix="workspace-"
                />
              )}
            </aside>
            <aside
              className="inspector"
              aria-label="Measurements and selected observations"
              hidden={segmentVisible || workspaceSketch}
            >
              {model.bitmap && (
                <ImageAdjustments
                  key={model.imageLoadId}
                  recipe={recipe}
                  onChange={wb.setDisplayRecipe}
                  compare={comparison}
                  onCompare={setComparison}
                  onExport={exportDerivative}
                />
              )}
              {model.bitmap && <IntensityHistogram bitmap={model.bitmap} />}
              <CalibrationPanel
                model={model}
                onField={wb.setField}
                onPixelSize={wb.applyPixelSize}
                onReference={wb.applyReference}
                onClear={wb.clearCalibration}
              />
              <section className="inspector-shell">
                <Tabs
                  id="inspector"
                  label="Observation inspector"
                  tabs={[
                    { value: "measure", label: "Measurement" },
                    { value: "record", label: "Selected record" },
                  ]}
                  value={inspectorTab}
                  onChange={setInspectorTab}
                />
                <div
                  id="inspector-panel-measure"
                  role="tabpanel"
                  aria-labelledby="inspector-tab-measure"
                  hidden={inspectorTab !== "measure"}
                >
                  <ObservationInspector
                    model={model}
                    onField={wb.setField}
                    onApplyPoints={wb.applyPoints}
                    onSave={wb.saveMeasurement}
                  />
                </div>
                <div
                  id="inspector-panel-record"
                  role="tabpanel"
                  aria-labelledby="inspector-tab-record"
                  tabIndex={0}
                  hidden={inspectorTab !== "record"}
                >
                  <ObservationDetails
                    row={selected}
                    model={model}
                    onShow={showSelected}
                    onRemove={wb.removeObservation}
                  />
                  {model.points.length > 0 && (
                    <p className="fine inspector-draft-note">
                      A separate unfinished line remains in your draft.
                    </p>
                  )}
                </div>
              </section>
            </aside>
            {workspaceSketch && active === "workspace" && (
              <aside className="inspector">
                <Sketchbook
                  compact
                  sketch={sketch}
                  reference={specimenReference}
                  onClose={() => setWorkspaceSketch(false)}
                />
              </aside>
            )}
          </div>
          <details className="workspace-results" open>
            <summary>
              {segmentVisible
                ? "Segmentation results"
                : `Measurements · ${model.rows.length}`}
            </summary>
            <label className="workspace-drawer-size">
              Drawer height
              <input
                type="range"
                min="110"
                max="320"
                value={resultsHeight}
                onChange={(event) =>
                  setResultsHeight(Number(event.target.value))
                }
              />
            </label>
            <div hidden={!segmentVisible}>
              <div ref={setSegmentExport} className="workspace-seg-exports" />
              <div ref={setSegmentResults} />
            </div>
            <div hidden={segmentVisible}>
              <ObservationTable
                model={model}
                onRemove={wb.removeObservation}
                onExport={wb.exportObservations}
                onSaveSession={wb.saveSession}
                onInspect={inspect}
                selectedId={selected?.measurement_id}
              />
            </div>
          </details>
        </section>
        <ObservationRecords
          active={active === "observations"}
          model={model}
          selected={selected}
          onSelect={inspect}
          onShow={showSelected}
          onRemove={wb.removeObservation}
          onOpenSession={chooseSession}
          onSaveSession={wb.saveSession}
        />
        <ResearchData
          active={active === "measurements"}
          model={model}
          announce={wb.announce}
          sketchOpen={analysisSketch}
          onToggleSketch={() => setAnalysisSketch((open) => !open)}
        >
          {active === "measurements" && analysisSketch && (
            <div className="pilot-sketch-grid pilot-analysis-sketch">
              <SpecimenReference image={model.image} />
              <Sketchbook
                sketch={sketch}
                reference={specimenReference}
                compact
                onClose={() => setAnalysisSketch(false)}
              />
            </div>
          )}
        </ResearchData>
        <SpecimenLibrary
          active={active === "specimens"}
          saving={savingSpecimen}
          onClose={() => setSavingSpecimen(false)}
          wb={wb}
          onOpenSketch={async (blob) => {
            const entry = readSketch(await blob.text());
            if (
              sketch.document.strokes.length &&
              !window.confirm(
                "Replace the current Sketchbook drawing with this saved sketch?",
              )
            )
              return;
            sketch.replace(entry.drawing);
            setSavedSketch(entry);
            navigate("/sketchbook");
          }}
          onUseRecording={(file, metadata) => {
            setLibraryRecording({ file, metadata });
            navigate("/live");
          }}
        />
        <SpecimenArchive
          active={active === "specimens"}
          onUpload={chooseImage}
          onExample={wb.openExample}
          onPrepared={wb.openPrepared}
          busy={model.loading}
        />
        <MeasurementGuidance active={active === "protocol"} />
        {(liveVisited || active === "live") && (
          <LiveLab
            active={active === "live"}
            onTransfer={wb.openImage}
            transferring={model.loading}
            libraryRecording={libraryRecording}
            sketch={sketch}
            onRecordingLoaded={() => setLibraryRecording(null)}
          />
        )}
        <Sources active={active === "sources"} />
        {(active === "creative" || active === "export") && (
          <CreativeLab
            key={active}
            exportOnly={active === "export"}
            model={model}
            chooseImage={chooseImage}
            sketch={sketch}
            creative={creative}
            wb={wb}
          />
        )}
        {active === "sketchbook" && (
          <section className="view pilot-view">
            <header className="pilot-heading">
              <div>
                <h1>Sketchbook Studio</h1>
                <p>Draw independently or alongside a specimen.</p>
              </div>
              <Link className="button" to="/export">
                Export Studio
              </Link>
            </header>
            <div className="pilot-sketch-grid">
              <div>
                <SpecimenReference image={sketchImage} />
                {savedSketch && sketchReference?.name && !sketchImage && (
                  <p>Saved reference · {sketchReference.name}</p>
                )}
                {savedSketch && model.image && !sketchImage && (
                  <button onClick={() => setSavedSketch(null)}>
                    Use current specimen as reference
                  </button>
                )}
              </div>
              <Sketchbook sketch={sketch} reference={sketchReference} />
            </div>
          </section>
        )}
        {active === "feedback" && <PilotFeedback />}
      </ResearchLayout>
      <input
        id="image-file"
        type="file"
        accept="image/png,image/jpeg"
        hidden
        ref={imageFile}
        onChange={receiveFile(wb.openImage)}
      />
      <input
        id="session-file"
        type="file"
        accept="application/json,.json"
        hidden
        ref={sessionFile}
        onChange={receiveFile(wb.importSession)}
      />
    </>
  );
}
