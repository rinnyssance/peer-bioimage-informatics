import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { preparedSpecimen } from "../prepared-specimens.js";

const slide = preparedSpecimen("prepared-onion-epidermis");

export default function FirstSession({ wb, upload }) {
  const dialog = useRef(null);
  const [guided, setGuided] = useState(false);
  const { model } = wb;
  const active = guided && model.image?.id === slide.id;
  useEffect(() => {
    if (model.image?.id !== slide.id) setGuided(false);
  }, [model.image?.id]);
  const next =
    model.points.length === 2
      ? "Check the distance and units. Add your Observer ID and an Observation note about the edges, then choose Save measurement."
      : model.points.length === 1
        ? "Choose the opposite end of the same wall span. Use Undo point to correct the start."
        : model.rows.length
          ? "Review your row in Measurements. Choose Save session for a reopenable file or Export all CSV for spreadsheet data."
          : "Inspect the outlines of a complete onion cell. Choose Measure a structure and click one end of a wall span, or enter both endpoints with the keyboard.";
  return (
    <>
      <button onClick={() => dialog.current.showModal()} aria-haspopup="dialog">
        Quick start
      </button>
      <dialog
        className="first-session"
        ref={dialog}
        aria-labelledby="start-heading"
      >
        <form method="dialog">
          <h2 id="start-heading">Start an observation</h2>
          <button>Close</button>
        </form>
        <p>
          Save your current session before switching specimens. Darkroom changes
          the interface only. It does not simulate darkfield microscopy.
        </p>
        <p>
          <Link to="/live" onClick={() => dialog.current.close()}>
            Connect a microscope
          </Link>{" "}
          · Choose a camera in Live Lab and allow access.
        </p>
        <p>
          <button
            onClick={() => {
              dialog.current.close();
              upload();
            }}
          >
            Upload an image
          </button>{" "}
          PNG or JPEG up to 20 MB
        </p>
        <p>
          <Link to="/specimens" onClick={() => dialog.current.close()}>
            Explore prepared slides
          </Link>{" "}
          · Open a credited field from the Library.
        </p>
        <button
          className="primary"
          disabled={model.loading}
          onClick={async () => {
            dialog.current.close();
            if (await wb.openPrepared(slide.id)) setGuided(true);
          }}
        >
          Guide me through onion epidermis
        </button>
      </dialog>
      {active && (
        <div className="session-tip">
          <span role="status">{next}</span>
          <button onClick={() => setGuided(false)}>End guide</button>
        </div>
      )}
    </>
  );
}
