import React from "react";
import { Link } from "react-router-dom";
import { assetPath } from "../browser-io.js";
import { SourceDocument } from "./SourceDocument.jsx";

export default function Sources({ active, onUpload, onExample }) {
  return (
    <section id="sources" className="view" hidden={!active}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">OPEN SCIENCE / ATTRIBUTION</div>
          <h1>A clear path back to the source.</h1>
          <p>
            Published data belongs to its creators. Every transformation should
            be visible.
          </p>
        </div>
        <a
          className="button primary"
          href="https://github.com/rinnyssance/peer-bioimage-informatics"
          target="_blank"
          rel="noopener"
        >
          View GitHub repository
        </a>
      </div>
      <div className="download-grid">
        <a
          href={assetPath("research/data/processed/published_well_subset.csv")}
          download
        >
          <strong>Published measurements</strong>
          <span>24 well profiles · CSV</span>
        </a>
        <a
          href={assetPath("research/collection/results/demo_measurements.csv")}
          download
        >
          <strong>Worked example</strong>
          <span>10 AI-prepared lines · CSV</span>
        </a>
        <a href={assetPath("research/collection/PROTOCOL.md")} download>
          <strong>Collection protocol</strong>
          <span>Method and limitations · Markdown</span>
        </a>
        <a href={assetPath("README.md")} download>
          <strong>README & full credits</strong>
          <span>Authors, versions, licenses, and setup</span>
        </a>
      </div>
      <div className="callout">
        The five-nucleus example uses AI-prepared endpoint estimates. It
        demonstrates a method; your independent observations need their own
        observer ID and session. ImageJ checks the arithmetic, not the
        biological boundary choices.
      </div>
      <SourceDocument
        id="credits-document"
        className="document credits-document"
        path="research/README.md"
      />
    </section>
  );
}
