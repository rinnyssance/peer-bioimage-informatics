import React from "react";
import { Link } from "react-router-dom";
import { assetPath } from "../browser-io.js";
import { preparedSpecimens } from "../prepared-specimens.js";

export default function SpecimenArchive({
  active,
  onUpload,
  onExample,
  onPrepared,
  busy,
}) {
  return (
    <section id="specimens" className="view" hidden={!active}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">SOURCE IMAGES / PROVENANCE</div>
          <h1>Specimen archive</h1>
          <p>
            Start with a documented source. Keep your observations connected to
            it.
          </p>
        </div>
        <button id="archive-upload" className="primary" onClick={onUpload}>
          ＋ Open your image
        </button>
      </div>
      <section
        aria-labelledby="prepared-slides-heading"
        className="prepared-slides"
      >
        <h2 id="prepared-slides-heading">Prepared slides</h2>
        <p>Choose a microscopy field to open it in the Research Workspace.</p>
        <div className="prepared-grid">
          {preparedSpecimens.map((specimen) => {
            const {
              id,
              name,
              scientificName,
              path,
              width,
              height,
              source,
              scaleBar,
            } = specimen;
            return (
              <article key={id} className="panel prepared-card">
                <button
                  className="prepared-thumbnail"
                  aria-label={`Open ${name} in Workspace`}
                  onClick={() => onPrepared(id)}
                  disabled={busy}
                >
                  <img
                    loading="lazy"
                    decoding="async"
                    src={assetPath(path)}
                    alt=""
                    width={width}
                    height={height}
                  />
                </button>
                <h3>{name}</h3>
                {scientificName && (
                  <p>
                    <i>{scientificName}</i>
                  </p>
                )}
                <p className="fine">
                  {scaleBar ? "Source scale bar" : "Uncalibrated"}
                </p>
                <p className="fine prepared-credit">
                  {source.author} · <a href={source.url}>Image source</a> ·{" "}
                  <a href={source.licenseUrl}>{source.license}</a>
                </p>
              </article>
            );
          })}
        </div>
      </section>
      <div className="archive-grid">
        <article className="specimen-card">
          <img
            src={assetPath("assets/examplehuman-dna.png")}
            alt="Grayscale DAPI-stained nuclei in the public ExampleHuman microscopy image"
          />
          <div className="specimen-card-body">
            <span className="badge">CC0 / PUBLIC SOURCE</span>
            <h2>Human nuclei</h2>
            <p>
              ExampleHuman · DAPI-stained DNA
              <br />
              512 × 512 pixels · Original image preserved
            </p>
            <dl className="metadata">
              <div>
                <dt>Image provided by</dt>
                <dd>Jason Moffat</dd>
              </div>
              <div>
                <dt>Distributed through</dt>
                <dd>CellProfiler examples</dd>
              </div>
              <div>
                <dt>Calibration</dt>
                <dd>Pixels only</dd>
              </div>
            </dl>
            <button id="load-example" className="primary" onClick={onExample}>
              Open worked example
            </button>
          </div>
        </article>
        <article className="archive-note">
          <div className="eyebrow">YOUR NEXT OBSERVATION</div>
          <h2>
            A small question.
            <br />A careful measurement.
          </h2>
          <p>
            Open a PNG or JPEG from your computer. Give the image and each
            object a consistent identifier, select endpoints, and export your
            observations.
          </p>
          <p>
            Your image stays in this browser tab. Download a session to keep the
            image, coordinates, measurements, and calibration together.
          </p>
          <Link to="/protocol" className="text-link">
            Read the collection protocol
          </Link>
        </article>
      </div>
    </section>
  );
}
