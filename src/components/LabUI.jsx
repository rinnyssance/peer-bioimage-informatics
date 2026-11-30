import React, { useEffect, useId, useRef, useState } from "react";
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
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return createPortal(
    <dialog
      id={id}
      aria-labelledby={titleId}
      className="lab-dialog"
      ref={ref}
      onCancel={onClose}
      onClose={onClose}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        <button aria-label={`Close ${title}`} onClick={onClose}>
          Close
        </button>
      </header>
      <div className="lab-dialog-body">{children}</div>
    </dialog>,
    document.body,
  );
}
function quantile(sorted, fraction) {
  const index = (sorted.length - 1) * fraction;
  const lower = Math.floor(index);
  return (
    sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower)
  );
}

export function CandidateAnalysis({
  cells = [],
  selected,
  onSelect,
  calibrated,
}) {
  const areas = cells
    .map((c) => c.area_px2)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  if (!areas.length)
    return <p className="empty">No analyzed candidates yet.</p>;
  const mean = areas.reduce((a, b) => a + b, 0) / areas.length;
  const median = quantile(areas, 0.5);
  const q1 = quantile(areas, 0.25);
  const q3 = quantile(areas, 0.75);
  const iqr = q3 - q1;
  const upperFence = q3 + 1.5 * iqr;
  const lowerFence = q1 - 1.5 * iqr;
  const outliers = areas.filter(
    (area) => area < lowerFence || area > upperFence,
  ).length;
  const bins = Array(12).fill(0),
    max = areas.at(-1) || 1;
  for (const a of areas) bins[Math.min(11, Math.floor((a / max) * 12))]++;
  const peak = Math.max(...bins);
  const scatter = cells.filter(
    (cell) =>
      Number.isFinite(cell.area_px2) && Number.isFinite(cell.circularity),
  );
  const circleMax = Math.max(1, ...scatter.map((cell) => cell.circularity));
  const areaX = (area) => 25 + (area / max) * 275;
  return (
    <div className="candidate-analytics">
      <div className="lab-analysis">
        <dl>
          <dt>Candidates</dt>
          <dd>{areas.length}</dd>
          <dt>Mean area</dt>
          <dd>{mean.toFixed(2)} px²</dd>
          <dt>Median area</dt>
          <dd>{median.toFixed(2)} px²</dd>
          <dt>Middle 50% span</dt>
          <dd>{iqr.toFixed(2)} px²</dd>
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
      <details>
        <summary>Area variation and review</summary>
        <figure>
          <svg
            viewBox="0 0 320 43"
            role="img"
            aria-label={`Area box plot. Minimum ${areas[0]}, lower quartile ${q1.toFixed(2)}, median ${median.toFixed(2)}, upper quartile ${q3.toFixed(2)}, maximum ${max} pixels squared`}
          >
            <line
              x1={areaX(areas[0])}
              x2={areaX(max)}
              y1="21"
              y2="21"
              stroke="currentColor"
            />
            <rect
              x={areaX(q1)}
              width={Math.max(1, areaX(q3) - areaX(q1))}
              y="10"
              height="22"
              fill="var(--sage)"
              stroke="currentColor"
            />
            <line
              x1={areaX(median)}
              x2={areaX(median)}
              y1="10"
              y2="32"
              stroke="currentColor"
            />
          </svg>
          <figcaption>
            Area box plot (px²), with minimum and maximum endpoints
          </figcaption>
        </figure>
        {scatter.length > 0 && (
          <figure>
            <svg
              viewBox="0 0 320 144"
              role="img"
              aria-label="Candidate area versus circularity scatter plot. Select a point with the pointer or use the Measurements table by keyboard."
            >
              <path d="M25 9V116H300" fill="none" stroke="currentColor" />
              <text x="146" y="141" fontSize="10" fill="currentColor">
                Area (px²)
              </text>
              <text x="2" y="11" fontSize="9" fill="currentColor">
                {circleMax.toFixed(2)}
              </text>
              <text x="273" y="130" fontSize="9" fill="currentColor">
                {max}
              </text>
              {scatter.map((cell) => (
                <circle
                  key={cell.id}
                  cx={areaX(cell.area_px2)}
                  cy={116 - (cell.circularity / circleMax) * 107}
                  r={cell.id === selected ? 5 : 3}
                  fill={
                    cell.id === selected ? "var(--copper)" : "var(--slate-blue)"
                  }
                  onClick={() => onSelect?.(cell.id)}
                >
                  <title>
                    Candidate {cell.id}: {cell.area_px2} px², circularity{" "}
                    {cell.circularity.toFixed(3)}
                  </title>
                </circle>
              ))}
            </svg>
            <figcaption>Area versus circularity</figcaption>
          </figure>
        )}
        <p>
          {outliers} area values outside the 1.5 × IQR fences. Inspect the masks
          before interpreting those regions.
        </p>
        {calibrated === false && (
          <p>
            No physical calibration is assigned. Areas are reported in pixels
            squared.
          </p>
        )}
      </details>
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
