import React from "react";
import { Link } from "react-router-dom";
import { assetPath } from "../browser-io.js";
import { SourceDocument } from "./SourceDocument.jsx";

export default function SpecimenArchive({ active, onUpload, onExample }) {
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
