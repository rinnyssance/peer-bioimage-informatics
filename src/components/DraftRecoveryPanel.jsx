import React from "react";

export default function DraftRecoveryPanel({ recovery, onRecover, onDiscard }) {
  return (
    <section
      id="recovery-banner"
      className="callout recovery-banner"
      aria-label="Local draft recovery"
      hidden={!recovery.message}
    >
      <p id="recovery-message">{recovery.message}</p>
      <div className="button-row">
        <button
          id="recover-draft"
          disabled={!recovery.pending}
          onClick={onRecover}
        >
          Recover matching draft
        </button>
        {(recovery.pending || recovery.corrupt) && (
          <button id="discard-draft" onClick={onDiscard}>
            Discard this checkpoint
          </button>
        )}
      </div>
    </section>
  );
}
