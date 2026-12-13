import React, { useState } from "react";
import { csv } from "../core.js";
import { download } from "../browser-io.js";
import { EVIDENCE_BYTE_LIMIT, evidencePackage, LABEL_TASKS, mergeEvidence, validateEvidence } from "../science/feature-evidence.js";

export default function FeatureEvidence({ targets, records, onRecords }) {
  const taskOptions = Object.entries(LABEL_TASKS).filter(([, { scope }]) =>
    targets.some((item) => item.scope === scope));
  const [task, setTask] = useState("");
  const [target, setTarget] = useState("");
  const [status, setStatus] = useState("recorded");
  const [label, setLabel] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [evidence, setEvidence] = useState("");
  const [group, setGroup] = useState("");
  const [message, setMessage] = useState("");
  const activeTask = taskOptions.some(([key]) => key === task) ? task : taskOptions[0]?.[0];
  const available = targets.filter((item) => item.scope === LABEL_TASKS[activeTask]?.scope);
  const selected = available.find((item) => item.target_id === target) ?? available[0];
  if (!activeTask && !records.length) return null;
  function add(event) {
    event.preventDefault();
    setMessage("");
    try {
      const record = validateEvidence({
        ...selected, id: crypto.randomUUID(), task: activeTask, status, label, reviewer, evidence,
        specimen_group: group, created_at: new Date().toISOString(),
      });
      onRecords(mergeEvidence(records, evidencePackage([record])));
      setMessage("Researcher annotation added to the evidence set.");
      setLabel("");
      setEvidence("");
    } catch (error) {
      setMessage(error.message);
    }
  }
  async function importFile(file) {
    if (!file) return;
    try {
      if (file.size > EVIDENCE_BYTE_LIMIT) throw new Error("The evidence file exceeds 24 MiB.");
      const merged = mergeEvidence(records, JSON.parse(await file.text()));
      onRecords(merged);
      setMessage(`${merged.length} records in the evidence set.`);
    } catch (error) {
      setMessage(error.message);
    }
  }
  function exportCSV() {
    const rows = records.map(({ features, source, ...record }) => ({
      ...record, source_kind: source.kind, acquisition_id: source.acquisition_id,
      raster_sha256: source.raster_sha256, condition: source.condition,
      ...Object.fromEntries(Object.entries(features).map(([key, value]) => ["feature_" + key, value])),
    }));
    download(csv(rows, [...new Set(rows.flatMap(Object.keys))]), "peer-feature-evidence.csv");
  }
  return <details className="scientific-object-panel">
    <summary>Feature evidence and labels</summary>
    <p>Collect independently reviewed examples for future classification. Record unknown when the evidence is insufficient.</p>
    {selected && <form onSubmit={add} aria-label="Record feature evidence">
      <div className="scientific-fields">
        <label>Annotation task<select aria-label="Annotation task" value={activeTask}
          onChange={(event) => { setTask(event.target.value); setTarget(""); }}>
          {taskOptions.map(([key, option]) => <option key={key} value={key}>{option.name}</option>)}
        </select></label>
        <label>Annotation target<select aria-label="Annotation target" value={selected.target_id} onChange={(e) => setTarget(e.target.value)}>
          {available.map((item) => <option key={item.target_id} value={item.target_id}>{item.title}</option>)}
        </select></label>
        <label>Evidence status<select aria-label="Evidence status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="recorded">Researcher-supplied label</option>
          <option value="unknown">Unknown or insufficient evidence</option>
        </select></label>
        {status === "recorded" && <label>Researcher label<input required maxLength={160} value={label} onChange={(e) => setLabel(e.target.value)} /></label>}
        <label>Reviewer<input required maxLength={160} value={reviewer} onChange={(e) => setReviewer(e.target.value)} /></label>
        <label>Independent specimen or acquisition group<input required maxLength={160} value={group} onChange={(e) => setGroup(e.target.value)} /></label>
        <label>Evidence source or uncertainty<textarea required maxLength={2000} value={evidence} onChange={(e) => setEvidence(e.target.value)} /></label>
      </div>
      <button>Record feature evidence</button>
    </form>}
    <p>{records.length} evidence {records.length === 1 ? "record" : "records"}</p>
    {message && <p role="status">{message}</p>}
    <div className="scientific-commands">
      <label>Import feature evidence<input type="file" accept=".json,application/json" onChange={(e) => {
        void importFile(e.target.files?.[0]); e.target.value = "";
      }} /></label>
      <button disabled={!records.length} onClick={() => download(JSON.stringify(evidencePackage(records)),
        "peer-feature-evidence.json", "application/json")}>Export feature evidence JSON</button>
      <button disabled={!records.length} onClick={exportCSV}>Export feature evidence CSV</button>
    </div>
    {records.length > 0 && <div className="scientific-object-table" role="region" aria-label="Collected feature evidence">
      <table><thead><tr><th>Task</th><th>Target</th><th>Group</th><th>Researcher label</th></tr></thead>
        <tbody>{records.slice(-12).reverse().map((row) => <tr key={row.id}>
          <td>{LABEL_TASKS[row.task].name}</td><td>{row.target_id}</td><td>{row.specimen_group}</td><td>{row.label ?? "Unknown"}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </details>;
}
