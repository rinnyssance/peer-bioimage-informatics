import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
export const into = (element, target) =>
  target ? createPortal(element, target) : element;
export function AgeStamp({ started }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 500);
    return () => clearInterval(timer);
  }, []);
  return <>{Math.max(0, (now - (started || now)) / 1000).toFixed(1)} s</>;
}
export function LabDialog({ title, open, onClose, children, id }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return createPortal(
    <dialog
      id={id}
      className="lab-dialog"
      ref={ref}
      onCancel={onClose}
      onClose={onClose}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label={`Close ${title}`} onClick={onClose}>
          Close
        </button>
      </header>
      <div className="lab-dialog-body">{children}</div>
    </dialog>,
    document.body,
  );
}
export function CandidateAnalysis({ cells = [] }) {
  const areas = cells
    .map((c) => c.area_px2)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  if (!areas.length)
    return <p className="empty">No analyzed candidates yet.</p>;
  const mean = areas.reduce((a, b) => a + b, 0) / areas.length,
    mid = Math.floor(areas.length / 2),
    median = areas.length % 2 ? areas[mid] : (areas[mid - 1] + areas[mid]) / 2;
  const bins = Array(12).fill(0),
    max = areas.at(-1) || 1;
  for (const a of areas) bins[Math.min(11, Math.floor((a / max) * 12))]++;
  const peak = Math.max(...bins);
  return (
    <div className="lab-analysis">
      <dl>
        <dt>Candidates</dt>
        <dd>{areas.length}</dd>
        <dt>Mean area</dt>
        <dd>{mean.toFixed(2)} px²</dd>
        <dt>Median area</dt>
        <dd>{median.toFixed(2)} px²</dd>
      </dl>
      <figure>
        <svg
          viewBox="0 0 480 125"
          role="img"
          aria-label="Histogram of current candidate mask areas in processing pixels squared"
        >
          {bins.map((n, i) => (
            <rect
              key={i}
              x={i * 39 + 4}
              y={105 - (n / peak) * 95}
              width="35"
              height={(n / peak) * 95}
              fill="var(--soft-sage)"
            />
          ))}
          <text x="4" y="122" fontSize="11" fill="currentColor">
            0
          </text>
          <text x="380" y="122" fontSize="11" fill="currentColor">
            {max.toFixed(0)} px²
          </text>
        </svg>
        <figcaption>
          Current analyzed frame · not a biological reference dataset
        </figcaption>
      </figure>
    </div>
  );
}
export function CandidateTable({ cells = [], selected = 0, onSelect }) {
  return (
    <div className="lab-candidate-scroll">
      <table className="lab-candidate-table">
        <thead>
          <tr>
            {[
              "ID",
              "Area (px²)",
              "Perimeter (px)",
              "Circularity",
              "Aspect ratio",
              "Review",
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cells.map((c) => (
            <tr key={c.id} aria-selected={selected === c.id}>
              <td>
                <button
                  onClick={() => onSelect(c.id)}
                  aria-label={`Inspect candidate ${c.id}`}
                >
                  {c.id}
                </button>
              </td>
              <td>{c.area_px2}</td>
              <td>{c.perimeter_px?.toFixed(2) ?? "—"}</td>
              <td>{c.circularity?.toFixed(3) ?? "—"}</td>
              <td>{c.aspect_ratio?.toFixed(3) ?? "—"}</td>
              <td>Unreviewed candidate</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!cells.length && (
        <p className="empty">
          No candidate measurements. Start processing or select a snapshot.
        </p>
      )}
    </div>
  );
}
export function RegionInspector({ cell }) {
  if (!cell)
    return (
      <p className="empty">
        Select a region in the viewport or Measurements table. IDs are
        tentative.
      </p>
    );
  return (
    <section className="lab-region">
      <h3>Candidate {cell.id}</h3>
      <dl>
        {[
          [
            "Centroid (sample image px)",
            `${cell.x_px.toFixed(2)}, ${cell.y_px.toFixed(2)}`,
          ],
          ["Area", `${cell.area_px2} px²`],
          [
            "Perimeter",
            cell.perimeter_px == null
              ? "—"
              : `${cell.perimeter_px.toFixed(2)} px`,
          ],
          ["Circularity", cell.circularity?.toFixed(3) ?? "—"],
          ["Aspect ratio", cell.aspect_ratio?.toFixed(3) ?? "—"],
          ["Review", "Unreviewed candidate"],
        ].map(([k, v]) => (
          <React.Fragment key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </React.Fragment>
        ))}
      </dl>
      <p className="fine">
        Sampled mask geometry, not biological identification. Coordinate
        transforms and calibration are preserved in the export.
      </p>
    </section>
  );
}
