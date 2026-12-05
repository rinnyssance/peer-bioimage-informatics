import React, { useRef } from "react";

// Original Peer line icons and botanical ornament; no external icon/font service.
export function Icon({ name, size = 20, ...props }) {
  const paths = {
    camera: "M3 6h12v12H3z M15 10l6-4v12l-6-4z M7 3h5",
    play: "M8 5 19 12 8 19z",
    workspace: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    records: "M5 3h12l3 3v15H5z M8 8h6 M8 12h8 M8 16h6",
    dataset: "M3 4h18v16H3z M3 9h18 M8 9v11 M14 9v11",
    specimen: "M12 2 21 7v10l-9 5-9-5V7z M8 8l8 4-4 6-4-10z",
    guidance: "M9 8c0-4 7-4 7 0 0 3-4 3-4 6 M12 18h.01",
    ruler: "M3 16 16 3l5 5L8 21z M7 13l3 3 M10 10l2 2 M13 7l3 3",
    pan: "M8 11V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7c0 5-3 7-7 7-3 0-4-1-6-4l-4-5c-1-2 1-3 3-1l2 2z",
    upload: "M12 16V3 M7 8l5-5 5 5 M4 16v5h16v-5",
    export: "M12 3v13 M7 11l5 5 5-5 M4 17v4h16v-4",
    save: "M3 3h15l3 3v15H3z M7 3v7h10V3 M7 21v-7h10v7",
    expand: "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6",
    fit: "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6 M8 8h8v8H8z",
    undo: "M8 5 3 10l5 5 M3 10h10c7 0 7 10 0 10",
    remove: "M4 6h16 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7",
    check: "M4 12l5 5L20 6",
    moon: "M18 3a9 9 0 1 0 3 14A9 9 0 0 1 18 3z",
    search: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6",
    chevron: "M8 9l4 4 4-4",
    spark: "M12 2l2 7 7 3-7 2-2 8-2-8-8-2 8-3z",
    boundary: "M4 6c6-5 14-3 16 4s-3 12-10 10S1 13 4 6z",
    info: "M12 11v6 M12 7h.01 M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20",
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d={paths[name] || paths.info} />
    </svg>
  );
}

export function BotanicalAccent() {
  return (
    <svg
      className="botanical-accent"
      viewBox="0 0 300 180"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth=".8"
    >
      <path d="M8 175C90 105 148 63 287 8 M57 135 35 71 M105 98l-3-76 M151 67l31-50 M86 113l78 20 M181 52l75 7" />
      {[
        ["M35 71C12 43 18 28 23 14c18 20 25 36 12 57z"],
        ["M35 71c-18-6-28-15-33-31 19 3 31 11 33 31z"],
        ["M58 134c-20-9-30-23-31-40 22 13 32 26 31 40z"],
        ["M102 56c-17-15-20-32-15-48 15 16 21 31 15 48z"],
        ["M106 96c-19-9-27-24-26-42 21 13 28 25 26 42z"],
        ["M150 69c6-24 21-38 41-42-7 21-21 34-41 42z"],
        ["M185 50c5-19 18-31 37-35-6 17-17 29-37 35z"],
        ["M208 36c23 1 40-7 48-23-23-2-39 5-48 23z"],
        ["M133 127c11-12 29-14 47-6-14 13-29 14-47 6z"],
        ["M180 53c18 17 38 22 57 15-16-15-35-20-57-15z"],
        ["M247 19c5-14 15-20 32-19-7 13-18 19-32 19z"],
      ].map(([d], i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

export function Tabs({ id, label, tabs, value, onChange }) {
  const ref = useRef(null);
  function keyDown(event, index) {
    let next;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft")
      next = (index + tabs.length - 1) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    onChange(tabs[next].value);
    ref.current.querySelectorAll('[role="tab"]')[next].focus();
  }
  return (
    <div
      className="instrument-tabs"
      role="tablist"
      aria-label={label}
      ref={ref}
    >
      {tabs.map((tab, index) => (
        <button
          key={tab.value}
          id={`${id}-tab-${tab.value}`}
          role="tab"
          aria-selected={value === tab.value}
          aria-controls={`${id}-panel-${tab.value}`}
          tabIndex={value === tab.value ? 0 : -1}
          onClick={() => onChange(tab.value)}
          onKeyDown={(event) => keyDown(event, index)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
