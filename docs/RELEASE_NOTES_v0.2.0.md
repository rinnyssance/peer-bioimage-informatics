# v0.2.0 — Experimental Research Preview

Experimental prerelease for scientific education, independent research and computational biology experimentation.

- [Open Peer Web](https://rinnyssance.github.io/peer-bioimage-informatics/).
- [Install Peer Local on Windows](WINDOWS.md) for the optional Python engine.
- Source version: `v0.2.0`. Hosted verification and deployment records are available in [GitHub Actions](https://github.com/rinnyssance/peer-bioimage-informatics/actions).

Biological segmentation and tracking are not scientifically validated.

## Included

- Peer Web: React/Vite Ivory/Darkroom workspaces, manual original-coordinate measurements, physical calibration, observation records, CSV and compatible JSON sessions, credited examples and research scripts.
- Browser microscope acquisition: discover/select a video device, inspect reported settings, start/stop preview, capture/transfer full decoded frames, record/download video and acquisition metadata, handle errors and release resources on departure.
- OpenCV.js experimental contours and centroid tracking: contrast/threshold/size controls, tentative IDs/trajectories, original-feed toggle, loss/ambiguity reporting, processing evidence, exports and recorded-video sampling.
- Peer Local: optional loopback Python API with scikit-image watershed, NumPy/SciPy/Pandas/Pillow, per-run instance proposals, selectable IDs, boundary/mask views, opacity and original/mask/provenance exports.
- Clear hosted installation guidance: Python controls do not probe localhost from public origins. No relaxation of API Host/Origin checks.
- Windows installer/startup script with pinned packages, verified build, port-conflict handling and owned-process cleanup.
- Deny-by-default source/static artifact allowlists, tests, inventories, receipt checks and a manual-only Pages publication path bound to an explicitly approved commit SHA.

## Scientific status and compatibility

Biological segmentation and tracking are **not scientifically validated**. Nuclei, foreground components, cell interiors and biological whole cells are distinct. Low contrast, missing walls, touching objects, crossings, stage motion and incomplete annotations can invalidate interpretation. Sparse manual references have shown mixed overlaps; no universal accuracy, clinical claim or fabricated confidence estimate is supplied.

Manual observation/session semantics and existing version1/2 compatibility are preserved. Captures use decoded video dimensions. Physical units require an explicit valid calibration for that setup; objective magnification and zoom are not calibration. Hardware exposure timestamps and measured acquisition frame rates are not inferred.

The static website cannot run Python. Peer Local requires a Git checkout, Node and Python3.12. No learned model weights or continuous live segmentation are included. Original upstream licenses, dataset credits and MIT licensing of Peer-authored work remain; data assets do not become MIT merely because they are in this repository.

## Deliberately future work

Live segmentation; optional Cellpose, MicroSAM, StarDist, CellProfiler, CellSAM and Trackpy adapters; organism tracking with validation; boundary correction; quantitative morphology; NumPy/Pandas/SciPy EDA; specimen-aware regression and scikit-learn; independently annotated data collection; and eventually original scientific models/methods. These require appropriate rights, resources and evaluation.
