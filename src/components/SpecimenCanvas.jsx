import IntensityMap from "./IntensityMap.jsx";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toImagePoint } from "../core.js";
import { number } from "../browser-io.js";
import { drawSpecimen } from "../canvas-render.js";
import { Icon, Tabs } from "./InterfaceElements.jsx";
import { displayScaleBar, preparedSpecimen } from "../prepared-specimens.js";

function ViewPreview({ bitmap, rows, overlays }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!bitmap) return;
    const canvas = ref.current,
      ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 160, 90);
    const scale = Math.min(
      160 / bitmap.naturalWidth,
      90 / bitmap.naturalHeight,
    );
    ctx.setTransform(
      scale,
      0,
      0,
      scale,
      (160 - bitmap.naturalWidth * scale) / 2,
      (90 - bitmap.naturalHeight * scale) / 2,
    );
    drawSpecimen(ctx, { bitmap, rows, zoom: scale, overlays, labels: false });
  }, [bitmap, rows, overlays]);
  return <canvas width={160} height={90} ref={ref} aria-hidden="true" />;
}

export function MeasurementToolbar({
  zoom,
  setZoom,
  fit,
  overlays,
  setOverlays,
  onClear,
  onUndo,
  tool,
  onTool,
  canvasRef,
  fullscreen,
  onFullscreen,
  canFullscreen,
  ready,
  onDigitalObjective,
}) {
  return (
    <div className="stage-tools">
      <div className="tool-group">
        <button
          id="select-line"
          aria-label="New line"
          className={tool === "measure" ? "active" : ""}
          aria-pressed={tool === "measure"}
          title="Start a new two-point line"
          onClick={() => {
            onTool("measure");
            onClear();
            canvasRef.current?.focus();
          }}
        >
          <Icon name="ruler" size={18} />
          <span>New line</span>
        </button>
        <button
          id="pan-tool"
          aria-label="Pan"
          className={tool === "pan" ? "active" : ""}
          aria-pressed={tool === "pan"}
          title="Pan the image without placing endpoints"
          onClick={() => onTool("pan")}
        >
          <Icon name="pan" size={18} />
          <span>Pan</span>
        </button>
        <button
          aria-label="Undo point"
          id="undo"
          title="Undo the last endpoint"
          onClick={onUndo}
        >
          <Icon name="undo" size={17} />
          <span>Undo point</span>
        </button>
      </div>
      <div className="tool-group zoom-tools">
        {onDigitalObjective && (
          <label className="prepared-objective">
            Digital view
            <select
              value=""
              onChange={(event) =>
                onDigitalObjective(Number(event.target.value))
              }
            >
              <option value="" disabled>
                Choose
              </option>
              <option value="1">Fit</option>
              <option value="2">2× fit</option>
              <option value="4">4× fit</option>
            </select>
          </label>
        )}
        <button
          id="zoom-out"
          aria-label="Zoom out"
          disabled={!ready}
          onClick={() => setZoom((current) => Math.max(0.05, current * 0.8))}
        >
          −
        </button>
        <output id="zoom-level" aria-label="Display zoom">
          {Math.round(zoom * 100)}%
        </output>
        <button
          id="zoom-in"
          aria-label="Zoom in"
          disabled={!ready}
          onClick={() => setZoom((current) => Math.min(8, current * 1.25))}
        >
          ＋
        </button>
        <button id="fit" onClick={fit} disabled={!ready}>
          <Icon name="fit" size={17} />
          <span>Fit</span>
        </button>
        <button
          id="canvas-fullscreen"
          aria-label={
            fullscreen ? "Exit image fullscreen" : "View image fullscreen"
          }
          title={
            canFullscreen
              ? "Image fullscreen"
              : "Fullscreen is unavailable in this browser"
          }
          disabled={!canFullscreen || !ready}
          onClick={onFullscreen}
        >
          <Icon name="expand" size={18} />
        </button>
      </div>
    </div>
  );
}

export default function SpecimenCanvas({
  hidden,
  model,
  active,
  onPoint,
  onUndo,
  onClear,
  selectedId,
  viewRequest,
  tool,
  onTool,
  announce,
  filter,
  split,
}) {
  const { bitmap, image, rows, points, scale } = model;
  const [preview, setPreview] = useState(null);
  const prepared = preparedSpecimen(image?.id);
  const canvasRef = useRef(null),
    stageRef = useRef(null),
    panelRef = useRef(null),
    fittedBitmap = useRef(null),
    pan = useRef(null);
  const [zoom, setZoom] = useState(1),
    [overlays, setOverlays] = useState(true),
    [labels, setLabels] = useState(false),
    [selection, setSelection] = useState(true);
  const [coordinate, setCoordinate] = useState(null),
    [dragging, setDragging] = useState(false),
    [fullscreen, setFullscreen] = useState(false);
  const mapped = overlays && preview?.bitmap === bitmap ? preview : null;
  const width = image?.raster.width ?? 512,
    height = image?.raster.height ?? 512;
  const scaleBar =
    scale && overlays
      ? displayScaleBar(scale, zoom, Math.min(100, (width * zoom) / 3))
      : null;
  const fitDigitalView = useCallback(
    (factor) => {
      if (!bitmap || !active || !stageRef.current) return;
      setZoom(
        Math.max(
          0.05,
          Math.min(
            factor *
              Math.min(
                (stageRef.current.clientWidth - 48) / bitmap.naturalWidth,
                (stageRef.current.clientHeight - 48) / bitmap.naturalHeight,
                2,
              ),
            8,
          ),
        ),
      );
    },
    [bitmap, active],
  );
  const fit = useCallback(() => fitDigitalView(1), [fitDigitalView]);
  useEffect(() => {
    if (!bitmap || !active || fittedBitmap.current === bitmap) return;
    const frame = requestAnimationFrame(() => {
      fit();
      fittedBitmap.current = bitmap;
    });
    return () => cancelAnimationFrame(frame);
  }, [bitmap, active, fit]);
  useEffect(() => {
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [fit]);
  useEffect(() => {
    setCoordinate(null);
  }, [image?.id]);
  useEffect(() => {
    if (selectedId) setOverlays(true);
  }, [selectedId, viewRequest]);
  useEffect(() => {
    const changed = () =>
      setFullscreen(document.fullscreenElement === panelRef.current);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  useEffect(() => {
    if (fullscreen) {
      const frame = requestAnimationFrame(fit);
      return () => cancelAnimationFrame(frame);
    }
  }, [fullscreen, fit]);
  useEffect(() => {
    if (!overlays) setPreview(null);
    if (bitmap)
      drawSpecimen(canvasRef.current.getContext("2d"), {
        bitmap,
        display: mapped?.canvas,
        rows,
        points,
        zoom,
        overlays,
        labels,
        selection,
        selectedId,
        filter: overlays && !mapped ? filter : "none",
        split: overlays && !mapped && split,
      });
  }, [
    bitmap,
    mapped,
    rows,
    points,
    zoom,
    overlays,
    labels,
    selection,
    selectedId,
    filter,
    split,
  ]);
  function eventPoint(event) {
    return toImagePoint(
      event.clientX,
      event.clientY,
      canvasRef.current.getBoundingClientRect(),
      width,
      height,
    );
  }
  function endPan(event) {
    pan.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === panelRef.current)
        await document.exitFullscreen();
      else await panelRef.current.requestFullscreen();
    } catch {
      announce(
        "This browser could not enter fullscreen. Zoom and Fit remain available.",
        true,
      );
    }
  }
  return (
    <div className="canvas-column" hidden={hidden}>
      <section
        className="stage-panel"
        aria-label="Image measurement workspace"
        ref={panelRef}
      >
        <div className="stage-top">
          <strong id="image-title">
            {image?.name ?? "Loading source image…"}
          </strong>
          <span id="image-meta" className="mono">
            {image ? `${width} × ${height} px` : ""}
          </span>
          {overlays && bitmap && (
            <IntensityMap
              key={model.imageLoadId}
              bitmap={bitmap}
              onPreview={setPreview}
            />
          )}
        </div>
        <MeasurementToolbar
          zoom={zoom}
          setZoom={setZoom}
          fit={fit}
          overlays={overlays}
          setOverlays={setOverlays}
          onClear={onClear}
          onUndo={onUndo}
          tool={tool}
          onTool={onTool}
          canvasRef={canvasRef}
          fullscreen={fullscreen}
          onFullscreen={toggleFullscreen}
          canFullscreen={Boolean(document.fullscreenEnabled)}
          ready={Boolean(bitmap)}
          onDigitalObjective={
            preparedSpecimen(image?.id) ? fitDigitalView : null
          }
        />
        <div
          id="image-stage"
          ref={stageRef}
          className={`image-stage ${tool === "pan" ? "pan-mode" : ""} ${dragging ? "dragging" : ""}`}
          onPointerDown={(event) => {
            if (tool !== "pan" || !bitmap) return;
            event.preventDefault();
            pan.current = {
              x: event.clientX,
              y: event.clientY,
              left: stageRef.current.scrollLeft,
              top: stageRef.current.scrollTop,
            };
            event.currentTarget.setPointerCapture?.(event.pointerId);
            setDragging(true);
          }}
          onPointerMove={(event) => {
            if (pan.current) {
              stageRef.current.scrollLeft =
                pan.current.left - (event.clientX - pan.current.x);
              stageRef.current.scrollTop =
                pan.current.top - (event.clientY - pan.current.y);
            }
          }}
          onPointerUp={endPan}
          onPointerCancel={endPan}
          onLostPointerCapture={() => {
            pan.current = null;
            setDragging(false);
          }}
        >
          <div
            className="canvas-surface"
            style={{ width: width * zoom + 32, height: height * zoom + 32 }}
          >
            <canvas
              id="image-canvas"
              ref={canvasRef}
              width={width}
              height={height}
              style={{ width: width * zoom, height: height * zoom }}
              tabIndex={0}
              aria-label="Microscopy image. Select two endpoints, or use keyboard coordinates in the measurement panel."
              onClick={(event) => {
                if (bitmap && !model.loading && tool === "measure") {
                  setOverlays(true);
                  onPoint(eventPoint(event));
                }
              }}
              onPointerMove={(event) => {
                if (bitmap) setCoordinate(eventPoint(event));
              }}
            />
            {scaleBar && (
              <div
                className="prepared-scale-bar"
                aria-label={`Scale bar ${scaleBar.label}`}
              >
                <span>{scaleBar.label}</span>
                <span
                  className="prepared-scale-rule"
                  style={{ width: scaleBar.width }}
                />
              </div>
            )}
          </div>
          <div className="canvas-mode-label">
            <Icon name="ruler" size={15} />
            {overlays ? "Manual measurement" : "Original image"}
            <span>
              {mapped
                ? mapped.name + " · display only"
                : "Original coordinates"}
            </span>
          </div>
          {(model.loading || !bitmap) && (
            <div id="stage-loading">
              {model.loadError ||
                (model.loading
                  ? "Preparing the image…"
                  : "Open an image, choose a Library slide or connect a camera in Live Lab.")}
            </div>
          )}
        </div>
        <div className="stage-bottom">
          <span id="coordinate" className="mono">
            {coordinate
              ? `X: ${number(coordinate[0], 1)}  Y: ${number(coordinate[1], 1)}`
              : "X: —  Y: —"}
          </span>
          <span id="stage-hint">
            {tool === "pan"
              ? "Drag to pan. Switch to New line to place endpoints."
              : points.length === 0
                ? "Click the first endpoint, then the second."
                : points.length === 1
                  ? "Select the second endpoint."
                  : "Save this observation, or start another line."}
          </span>
          <span id="pixel-scale" className="mono">
            {scale ? `${number(scale, 6)} µm/px` : "PIXEL UNITS"}
          </span>
        </div>
      </section>
      <div className="viewer-controls">
        <section className="panel image-views">
          <Tabs
            id="image-view"
            label="Image view"
            tabs={[
              { value: "measurements", label: "Measurements" },
              { value: "original", label: "Original image" },
            ]}
            value={overlays ? "measurements" : "original"}
            onChange={(value) => setOverlays(value === "measurements")}
          />
          <div className="view-thumbnails">
            <button
              className={overlays ? "active" : ""}
              onClick={() => setOverlays(true)}
              aria-label="Show saved measurement lines"
            >
              <ViewPreview bitmap={bitmap} rows={rows} overlays />
              <span>Recorded lines · {rows.length}</span>
            </button>
            <button
              className={!overlays ? "active" : ""}
              onClick={() => setOverlays(false)}
              aria-label="Show original image without overlays"
            >
              <ViewPreview bitmap={bitmap} rows={rows} overlays={false} />
              <span>Original image</span>
            </button>
          </div>
          <div
            id="image-view-panel-measurements"
            role="tabpanel"
            aria-labelledby="image-view-tab-measurements"
            className="fine"
            hidden={!overlays}
          >
            Manual line overlays · no segmentation results.
          </div>
          <div
            id="image-view-panel-original"
            role="tabpanel"
            aria-labelledby="image-view-tab-original"
            className="fine"
            hidden={overlays}
          >
            Original raster · all overlays hidden.
          </div>
        </section>
        <section className="panel display-controls">
          <h2>Display</h2>
          <label>
            <input
              id="display-lines"
              type="checkbox"
              checked={overlays}
              onChange={(event) => setOverlays(event.target.checked)}
            />
            Saved lines
          </label>
          <label>
            <input
              id="display-labels"
              type="checkbox"
              checked={labels}
              onChange={(event) => setLabels(event.target.checked)}
              disabled={!overlays}
            />
            Object labels
          </label>
          <label>
            <input
              id="display-selection"
              type="checkbox"
              checked={selection}
              onChange={(event) => setSelection(event.target.checked)}
              disabled={!overlays}
            />
            Current endpoints
          </label>
          <button
            id="show-lines"
            onClick={() => setOverlays((current) => !current)}
            aria-pressed={overlays}
          >
            {overlays ? "Overlays on" : "Overlays off"}
          </button>
        </section>
      </div>
      <div className="image-credit" id="image-credit">
        {prepared ? (
          <span>
            {prepared.name} · {prepared.source.author} ·{" "}
            <a href={prepared.source.url}>{prepared.source.license}</a>
          </span>
        ) : image?.example ? (
          <>
            Image: Jason Moffat · CellProfiler ExampleHuman · CC0.{" "}
            <Link to="/sources">Source & attribution</Link>. Example lines are
            AI-prepared estimates.
          </>
        ) : (
          image && (
            <>
              Local image · {image.name}. Source attribution is user-supplied.
            </>
          )
        )}
      </div>
      <p id="integrity-status" className="image-credit" role="status">
        {model.warning ||
          (image
            ? prepared
              ? "Prepared slide · See Specimen notes for the observation activity."
              : image.example
                ? "Pinned example pixels and attribution matched."
                : "Current encoded image and decoded raster are hashed locally. Source attribution is user-supplied."
            : "")}
      </p>
    </div>
  );
}
