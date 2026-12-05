import React from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useTheme } from "../hooks/useTheme.js";
import { number } from "../browser-io.js";
import { BotanicalAccent, Icon } from "./InterfaceElements.jsx";
import { RELEASE_VERSION, supportsLocalEngine } from "../runtime-mode.js";

export function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return (
    <button
      id="theme"
      className="theme-button"
      onClick={toggle}
      aria-pressed={dark}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
    >
      <Icon name="moon" size={18} />
      <span>{dark ? "Ivory" : "Darkroom"}</span>
    </button>
  );
}
export function ResearchNavigation() {
  const views = [
    ["workspace", "Workspace", "workspace"],
    ["live", "Live Lab", "camera"],
    ["measurements", "Analysis", "dataset"],
    ["observations", "Records", "records"],
    ["specimens", "Library", "specimen"],
    ["creative", "Creative Lab", "workspace"],
    ["sketchbook", "Sketchbook", "records"],
  ];
  return (
    <nav aria-label="Main navigation">
      {views.map(([id, label, icon]) => (
        <NavLink key={id} to={"/" + id} data-view={id}>
          <Icon name={icon} size={21} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
export default function ResearchLayout({
  children,
  notice,
  recovery,
  model,
  onSave,
  onOpen,
}) {
  const { pathname } = useLocation();
  const live = pathname === "/live";
  return (
    <div
      className={
        live
          ? "peer-shell live-shell"
          : pathname === "/workspace"
            ? "peer-shell workspace-shell"
            : "peer-shell"
      }
    >
      <a
        className="skip"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main").focus();
        }}
      >
        Skip to workspace
      </a>
      <div id="peer-release" className="release-banner">
        <span id={live ? "peer-build" : undefined}>
          {supportsLocalEngine(window.location) ? "Peer Local" : "Peer Web"} · v
          {RELEASE_VERSION} · Experimental Research Preview · Biological
          segmentation and tracking are not scientifically validated.
        </span>
      </div>
      <header className="masthead">
        <Link to="/workspace" className="brand" aria-label="Peer home">
          <strong>Peer</strong>
          <span>A Closer Look at Life</span>
        </Link>
        <ResearchNavigation />
        <Link
          className="button peer-context-help"
          to="/protocol"
          data-view="protocol"
          aria-label="Help and measurement guidance"
        >
          Help
        </Link>
        <ThemeToggle />
      </header>
      <main id="main" tabIndex={-1}>
        <div className="botanical-border">
          <BotanicalAccent />
          <BotanicalAccent />
        </div>
        <div
          id="notice"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={notice?.error ? "error" : ""}
        >
          {notice?.text}
        </div>
        {recovery}
        {children}
      </main>
      {!live && (
        <footer className="instrument-footer">
          <div className="footer-context">
            <span
              className="readiness-dot"
              data-ready={Boolean(model?.image)}
            />
            <span id="footer-status">
              {model?.loading
                ? "Loading image locally"
                : model?.image
                  ? "Image ready · local-first"
                  : "Open an image"}
            </span>
            <span className="footer-scale mono">
              {model?.scale
                ? `Calibration: ${number(model.scale, 6)} µm/pixel`
                : "Pixels only · no physical calibration"}
            </span>
          </div>
          <div className="footer-actions">
            <span className="save-status">
              {model?.saving
                ? "Preparing download…"
                : model?.dirty
                  ? "Unsaved changes"
                  : "No pending edits"}
            </span>
            <button
              id="open-session-footer"
              onClick={onOpen}
              disabled={model?.loading}
            >
              <Icon name="records" size={17} /> Session
            </button>
            <button
              id="save-session-footer"
              onClick={onSave}
              disabled={!model?.image || model?.saving || model?.loading}
            >
              <Icon name="save" size={17} /> Save
            </button>
            <Link to="/export">
              <Icon name="export" size={17} /> Export Studio
            </Link>
            <Link to="/sources">
              <Icon name="info" size={17} /> Sources
            </Link>
          </div>
        </footer>
      )}
    </div>
  );
}
