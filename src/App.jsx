import React, { useEffect, useRef, useState } from "react";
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
import { Tabs } from "./components/InterfaceElements.jsx";

export default function App() {
  const navigate = useNavigate(),
    { pathname } = useLocation();
  const active = pathname.slice(1) || "workspace";
  const [liveVisited, setLiveVisited] = useState(false);
  useEffect(() => { if (active === 'live') setLiveVisited(true); }, [active]);
  const wb = usePeerWorkbench(() => navigate("/workspace")),
    { model } = wb;
  const imageFile = useRef(null),
    sessionFile = useRef(null);
  const [selectedId, setSelectedId] = useState(null),
    [inspectorTab, setInspectorTab] = useState("measure");
  const [canvasTool, setCanvasTool] = useState("measure"),
    [viewRequest, setViewRequest] = useState(0);
  const selected =
    model.rows.find((row) => row.measurement_id === selectedId) || null;
  useEffect(() => {
    setSelectedId(null);
    setInspectorTab("measure");
    setCanvasTool("measure");
  }, [model.image?.id]);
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
    navigate("/workspace");
    setInspectorTab("record");
    setViewRequest((current) => current + 1);
  };
  const measure = () => {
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
        >
          <div className="page-heading workspace-heading">
            <div>
              <div className="eyebrow">PEER / IMAGE MEASUREMENT</div>
              <h1>Research Workspace</h1>
              <p>
                Inspect microscopy images, measure structures, and preserve the
                evidence.
              </p>
            </div>
            <SessionControls
              onOpen={chooseSession}
              onUpload={chooseImage}
              busy={model.loading}
            />
          </div>
          <div className="workspace-grid">
            <SpecimenCanvas
              model={model}
              active={active === "workspace"}
              onPoint={point}
              onUndo={wb.undoPoint}
              onClear={newLine}
              selectedId={selected?.measurement_id}
              viewRequest={viewRequest}
              tool={canvasTool}
              onTool={setCanvasTool}
              announce={wb.announce}
            />
            <WorkflowRail
              wb={wb}
              onUpload={chooseImage}
              onMeasure={measure}
              onRecords={() => navigate("/observations")}
            />
            <aside
              className="inspector"
              aria-label="Measurements and selected observations"
            >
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
          </div>
          <div className="workspace-record-link">
            <Link to="/observations">Open searchable observation records</Link>
            <span>Review notes, saved scales and source provenance.</span>
          </div>
          <ObservationTable
            model={model}
            onRemove={wb.removeObservation}
            onExport={wb.exportObservations}
            onSaveSession={wb.saveSession}
            onInspect={inspect}
            selectedId={selected?.measurement_id}
          />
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
        />
        <SpecimenArchive
          active={active === "specimens"}
          onUpload={chooseImage}
          onExample={wb.openExample}
        />
        <MeasurementGuidance active={active === "protocol"} />
        {(liveVisited || active === 'live') && <LiveLab
          active={active === "live"}
          onTransfer={wb.openImage}
          transferring={model.loading}
        />}
        <Sources active={active === "sources"} />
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
