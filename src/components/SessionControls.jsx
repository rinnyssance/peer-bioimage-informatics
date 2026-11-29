import React from "react";

export default function SessionControls({
  onOpen,
  onUpload,
  onSave,
  busy,
  disabled,
}) {
  if (onSave)
    return (
      <button id="save-session" onClick={onSave} disabled={disabled || busy}>
        Save session
      </button>
    );
  return (
    <div className="heading-actions">
      <button id="restore-session" onClick={onOpen} disabled={busy}>
        Open session
      </button>
      <button
        className="primary"
        id="upload"
        onClick={onUpload}
        disabled={busy}
      >
        ＋ Open image
      </button>
    </div>
  );
}
