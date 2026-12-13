import React, { useState } from "react";
import { Link } from "react-router-dom";
import { download } from "../browser-io.js";
import { imageBytes } from "../session.js";
import { canvasPNG, flattenSketch, makeCanvas } from "../sketch.js";
import IntensityHistogram from "./IntensityHistogram.jsx";
import { preparedSpecimen } from "../prepared-specimens.js";

const presets = {
  Natural: {},
  Amber: { sepia: 0.65, saturation: 1.25 },
  Cosmos: { hue: 115, contrast: 1.25 },
  Botanica: { hue: 40, saturation: 1.35 },
  Inferno: { sepia: 0.55, hue: -35, saturation: 2 },
  Opal: { brightness: 1.2, saturation: 0.6, contrast: 0.9 },
  Darwin: { sepia: 0.9, contrast: 1.15 },
  Obsidian: { saturation: 0, contrast: 1.4 },
  Pelagic: { sepia: 0.35, hue: 135, contrast: 1.15 },
  Prism: { hue: 75, saturation: 1.8, contrast: 1.15 },
};
const neutral = { brightness: 1, contrast: 1, saturation: 1, sepia: 0, hue: 0 };
const controls = [
  ["brightness", "Brightness", 0.5, 1.8, 0.05],
  ["contrast", "Contrast", 0.5, 2, 0.05],
  ["saturation", "Saturation", 0, 2.5, 0.05],
  ["hue", "Hue", -180, 180, 5],
];

function displayFilter(recipe) {
  const { brightness, contrast, saturation, hue, sepia } = recipe;
  return `brightness(${brightness}) contrast(${contrast}) sepia(${sepia}) saturate(${saturation}) hue-rotate(${hue}deg)`;
}

export function SpecimenReference({ image, filter = "none", compare = "" }) {
  const source = preparedSpecimen(image?.id)?.source;
  return (
    <figure className="pilot-reference">
      {image ? (
        <>
          <img
            src={image.src}
            alt="Current microscopy specimen"
            style={{ filter }}
          />
          <figcaption>
            {image.name} {compare && `· ${compare}`}
            {source && (
              <span className="prepared-figure-credit">
                {source.author} · <a href={source.url}>Image source</a> ·{" "}
                <a href={source.licenseUrl}>{source.license}</a>
              </span>
            )}
          </figcaption>
        </>
      ) : (
        <div className="pilot-empty">
          <p>Choose a specimen to use as a reference.</p>
          <Link className="button" to="/specimens">
            Open Library
          </Link>
        </div>
      )}
    </figure>
  );
}

function creativeImage(bitmap, filter) {
  const scale = Math.min(
    1,
    2400 / Math.max(bitmap.naturalWidth, bitmap.naturalHeight),
  );
  const canvas = makeCanvas(
    Math.max(1, Math.round(bitmap.naturalWidth * scale)),
    Math.max(1, Math.round(bitmap.naturalHeight * scale)),
  );
  const context = canvas.getContext("2d");
  context.filter = filter;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function shareCard(bitmap, filter, sketch, source) {
  const pane = creativeImage(bitmap, filter);
  const withSketch = Boolean(sketch);
  const width = withSketch ? pane.width * 2 + 96 : pane.width + 64;
  const height = Math.max(pane.height, withSketch ? 350 : 120);
  const canvas = makeCanvas(
    Math.max(width, 420),
    height + (source ? 163 : 115),
  );
  const context = canvas.getContext("2d");
  context.fillStyle = "#F2EBDD";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#1C1D1B";
  context.font = "26px serif";
  context.fillText("Peer · Creative Display", 32, 46);
  context.drawImage(pane, 32, 70);
  if (withSketch) {
    const drawing = flattenSketch(sketch);
    const ratio = Math.min(
      (canvas.width - pane.width - 96) / drawing.width,
      height / drawing.height,
    );
    const x = pane.width + 64;
    context.drawImage(
      drawing,
      x,
      70,
      drawing.width * ratio,
      drawing.height * ratio,
    );
    context.font = "16px sans-serif";
    context.fillText(
      "Observational sketch",
      x,
      height + 93,
      canvas.width - x - 16,
    );
  }
  context.font = "16px sans-serif";
  context.fillText(
    filter === "none"
      ? "Creative rendering · original display"
      : "Creative rendering · display adjustments applied",
    32,
    height + 93,
    canvas.width - 64,
  );
  if (source) {
    context.fillText(
      `${source.title} · ${source.author} · ${source.license}`,
      32,
      height + 115,
      canvas.width - 64,
    );
    context.fillText(source.url, 32, height + 137, canvas.width - 64);
  }
  return canvas;
}

export function CreativeLab({
  model,
  chooseImage,
  sketch,
  wb,
  exportOnly = false,
  creative,
}) {
  const { image, bitmap } = model;
  const source = preparedSpecimen(image?.id)?.source;
  const { recipe, setRecipe, preset, setPreset, original, setOriginal } =
    creative;
  const [status, setStatus] = useState("");
  const filter = original ? "none" : displayFilter(recipe);
  function select(name) {
    setRecipe({ ...neutral, ...presets[name] });
    setPreset(name);
    setOriginal(false);
  }
  async function exportPNG(kind) {
    setStatus("");
    try {
      const canvas =
        kind === "drawing"
          ? flattenSketch(sketch.document)
          : kind === "image"
            ? creativeImage(bitmap, filter)
            : shareCard(
                bitmap,
                filter,
                kind === "pair" ? sketch.document : null,
                source,
              );
      const names = {
        drawing: "sketch",
        image: "creative-display",
        pair: "specimen-and-sketch",
        card: "creative-share-card",
      };
      download(await canvasPNG(canvas), `peer-${names[kind]}.png`, "image/png");
      setStatus("PNG download prepared.");
    } catch (error) {
      setStatus(error.message);
    }
  }
  function originalBytes() {
    const type = image.src.startsWith("data:image/png;")
      ? "image/png"
      : "image/jpeg";
    download(
      imageBytes(image.src),
      type === "image/png" ? "peer-original.png" : "peer-original.jpg",
      type,
    );
  }
  if (exportOnly)
    return (
      <section className="view pilot-view">
        <header className="pilot-heading">
          <h1>Export Studio</h1>
        </header>
        <div className="pilot-export-grid">
          <section className="panel pilot-card">
            <h2>Scientific files</h2>
            <p>Save a session to reopen your image and observations. Export CSV to work with rows in a spreadsheet.</p>
            <p>
              Keep the original specimen, measurement provenance and session
              data together.
            </p>
            <button disabled={!image} onClick={originalBytes}>
              Download original image
            </button>
            <button
              disabled={!model.rows.length}
              onClick={() => wb.exportObservations()}
            >
              Download measurements CSV
            </button>
            <button
              disabled={!image || model.saving || model.loading}
              onClick={() => wb.saveSession()}
            >
              Download session JSON
            </button>
          </section>
          <section className="panel pilot-card">
            <h2>Creative Share Card</h2>
            <p>Export the current Creative Display with a label for sharing.</p>
            <button disabled={!bitmap} onClick={() => exportPNG("card")}>
              Download share card PNG
            </button>
          </section>
          <section className="panel pilot-card">
            <h2>Sketch export</h2>
            <p>Save a drawing by itself or beside the current specimen.</p>
            <button
              disabled={!sketch.document.strokes.length}
              onClick={() => exportPNG("drawing")}
            >
              Download drawing PNG
            </button>
            <button
              disabled={!bitmap || !sketch.document.strokes.length}
              onClick={() => exportPNG("pair")}
            >
              Download specimen and sketch PNG
            </button>
          </section>
        </div>
        <p role="status">{status}</p>
      </section>
    );
  return (
    <section className="view pilot-view">
      <header className="pilot-heading">
        <div>
          <h1>Creative Lab</h1>
          <p>Explore the visual qualities of your microscopy images.</p>
        </div>
        <div className="button-row">
          <button onClick={chooseImage} disabled={model.loading}>
            Open image
          </button>
          <Link
            className="button"
            to="/specimens"
            state={{ returnTo: "creative" }}
          >
            From Library
          </Link>
          <Link className="button" to="/export">
            Export Studio
          </Link>
        </div>
      </header>
      <div className="pilot-creative-grid">
        <aside className="panel pilot-card">
          <h2>Presets</h2>
          <p>Compare with the original before sharing. Display effects do not change measured distances.</p>
          <div
            className="pilot-presets"
            role="group"
            aria-label="Creative presets"
          >
            {Object.keys(presets).map((name) => (
              <button
                key={name}
                aria-pressed={preset === name}
                onClick={() => select(name)}
              >
                {name}
              </button>
            ))}
          </div>
        </aside>
        <div className="pilot-display">
          <div className="pilot-display-toolbar">
            <strong className="pilot-creative-label">Creative Display</strong>
            <div className="button-row">
              <button aria-pressed={original} onClick={() => setOriginal(true)}>
                Original
              </button>
              <button
                aria-pressed={!original}
                onClick={() => setOriginal(false)}
              >
                Edited
              </button>
            </div>
          </div>
          <SpecimenReference image={image} filter={filter} />
          <div className="button-row pilot-display-actions">
            <Link className="button" to="/sketchbook">
              Open Sketchbook
            </Link>
            <button disabled={!bitmap} onClick={() => exportPNG("image")}>
              Export display PNG
            </button>
          </div>
        </div>
        <aside className="panel pilot-card pilot-adjustments">
          <h2>Display adjustments</h2>
          {controls.map(([key, label, min, max, step]) => (
            <label key={key}>
              <span>{label}</span>
              <output>
                {recipe[key]}
                {key === "hue" ? "°" : ""}
              </output>
              <input
                aria-label={label}
                type="range"
                min={min}
                max={max}
                step={step}
                value={recipe[key]}
                onChange={(event) => {
                  setRecipe({ ...recipe, [key]: Number(event.target.value) });
                  setPreset("custom");
                  setOriginal(false);
                }}
              />
            </label>
          ))}
          <button onClick={() => select("Natural")}>Reset display</button>
          {bitmap && <IntensityHistogram bitmap={bitmap} />}
        </aside>
      </div>
      <p role="status">{status}</p>
      <Link to="/feedback">Optional pilot feedback</Link>
    </section>
  );
}

export function useCreativeDisplay() {
  const [recipe, setRecipe] = useState(neutral);
  const [preset, setPreset] = useState("Natural");
  const [original, setOriginal] = useState(false);
  return { recipe, setRecipe, preset, setPreset, original, setOriginal };
}

export function PilotFeedback() {
  const [saved, setSaved] = useState(false);
  return (
    <section className="view pilot-view pilot-feedback">
      <header className="pilot-heading">
        <h1>Pilot Feedback</h1>
        <p>Omit personal identifiers and confidential specimen details.</p>
      </header>
      <p>Optional. Download your responses and share them if you choose.</p>
      <form
        className="panel pilot-card"
        onSubmit={(event) => {
          event.preventDefault();
          const responses = Object.fromEntries(
            new FormData(event.currentTarget),
          );
          download(
            JSON.stringify({ version: 1, responses }, null, 2),
            "peer-pilot-feedback.json",
            "application/json",
          );
          setSaved(true);
        }}
      >
        <label>
          Microscopy experience
          <select name="experience">
            <option value="">Choose an option</option>
            <option>First time</option>
            <option>Occasional</option>
            <option>Regular</option>
          </select>
        </label>
        <label>
          Most useful workspace
          <select name="workspace">
            <option value="">Choose an option</option>
            {[
              "Workspace",
              "Live Lab",
              "Creative Lab",
              "Sketchbook",
              "Library",
              "Analysis",
              "Export Studio",
            ].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Ease of use
          <select name="ease">
            <option value="">Choose a rating</option>
            <option value="1">1 · Very difficult</option>
            <option>2</option>
            <option>3</option>
            <option>4</option>
            <option value="5">5 · Very easy</option>
          </select>
        </label>
        <label>
          What could be improved?
          <textarea rows="4" name="comments" maxLength={2000} />
        </label>
        <button className="primary">Download feedback</button>
        {saved && (
          <p role="status">
            Feedback download prepared. Your responses stay on this device.
          </p>
        )}
      </form>
    </section>
  );
}
