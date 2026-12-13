import React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App.jsx";
import "./style.css";
import "./live-workspace.css";
import "./pilot.css";
import "./precision.css";

// Keep existing shared #workspace links readable after introducing hash routes.
function normalizeLegacyHash() {
  if (
    /^#(workspace|live|observations|specimens|measurements|protocol|sources)$/.test(
      location.hash,
    )
  ) {
    location.replace(
      location.pathname + location.search + "#/" + location.hash.slice(1),
    );
  }
}
normalizeLegacyHash();
window.addEventListener("hashchange", normalizeLegacyHash);

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
