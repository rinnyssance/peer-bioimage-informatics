import React from "react";
import { Link } from "react-router-dom";
import { assetPath } from "../browser-io.js";
import { SourceDocument } from "./SourceDocument.jsx";

export default function MeasurementGuidance({ active, onUpload, onExample }) {
  return (
    <section id="protocol" className="view" hidden={!active}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">METHOD / COLLECTION PROTOCOL v1.0</div>
          <h1>Good data begins before the first click.</h1>
          <p>A repeatable path from source image to paired observations.</p>
        </div>
        <a
          className="button"
          href={assetPath("research/collection/PROTOCOL.md")}
          download
        >
          Download protocol
        </a>
      </div>
      <div className="protocol-grid">
        <aside className="protocol-sidebar">
          <h2>Measurement guidance</h2>
          <div className="eyebrow">COLLECTION SEQUENCE</div>
          <ol>
            <li>Preserve the source</li>
            <li>Define eligible objects</li>
            <li>Place length and width</li>
            <li>Record units and calibration</li>
            <li>Validate and repeat</li>
          </ol>
          <Link className="button primary" to="/workspace">
            Begin measuring
          </Link>
          <p>
            Use the image’s verified pixel size or a known reference line.
            Display zoom and objective magnification do not establish physical
            calibration.
          </p>
          <p>
            Save your original image and JSON session, then export records with
            their source and saved calibration. Keep independently collected
            observations separate from the AI-prepared example.
          </p>
          <p>
            Peer currently measures straight lines. Segmentation, boundary
            editing, area, perimeter and fluorescence processing are
            unavailable. Darkroom changes appearance only.
          </p>
          <Link className="text-link" to="/sources">
            Dataset credits and scientific limitations
          </Link>
          <a
            className="text-link"
            href={assetPath("research/collection/WORKED_EXAMPLE.md")}
            target="_blank"
            rel="noopener"
          >
            Read the worked example
          </a>
          <a
            className="text-link"
            href={assetPath("research/collection/capture_endpoints.ijm")}
            download
          >
            ImageJ capture macro
          </a>
        </aside>
        <SourceDocument
          id="protocol-document"
          className="document"
          path="research/collection/PROTOCOL.md"
        />
      </div>
    </section>
  );
}
