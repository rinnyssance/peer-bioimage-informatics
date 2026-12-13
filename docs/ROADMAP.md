# Future educational and research direction

## Scientific analysis engine checklist

| Phase | Status |
| --- | --- |
| 1. Foundation | Implemented in the experimental Workspace workflow. Synthetic and browser checks cover the supported paths. Biological validation remains an open task. |
| 2. Quantitative analysis | Implemented experimental per-object geometry, intensity, texture and spatial measurements, two-way overlay/table selection, analyst corrections with undo, and statistical filtering and plots. Independent biological validation and persistent analysis sessions are Phase 3 work. |
| 3. Validation and reproducibility | Implemented reference annotation and scoring, multiple-settings comparison, a scikit-image fixture benchmark, a structured notebook and scientific session export and same-raster rerun. Reference collection and benchmark coverage across imaging modalities remain open. |
| 4. Dynamic analysis | Implemented configurable live association gaps, trajectory metrics, stationary-fiducial translation correction, displacement and speed distributions, MSD plots and exports, and synthetic trajectory checks. Independent identity and motion validation remains open. |
| 5. Experimental intelligence | Implemented adjustable profiles for ten prepared fields, deterministic exploratory grouping with scatterplots and image overlays, and provenance-rich feature label collection. Supervised classification and biological validation await independent annotated acquisitions. |
| Scope limits | Measured 3D volume from a 2D image and biological identification from an unvalidated mask are unsupported. |

The [implementation plan](SCIENTIFIC_UPGRADE_PLAN.md) maps each phase to the existing code. The [validation record](VALIDATION.md) describes current evidence.

Phase 2A adds browser camera discovery, preview, still capture/measurement transfer and local video recording in Live Lab. Physical microscope compatibility remains device/browser-dependent and must be tested. See [Live Lab](LIVE_LAB.md). Experimental OpenCV contours/tracking and optional local still-frame watershed are now available. Continuous live segmentation, validated organism tracking and time-lapse scheduling remain future work.

## Proposed learning sequence

1. Improve reproducible collection protocols and collect independently annotated microscopy datasets with documented rights, calibration and specimen identifiers.
2. Extend NumPy and Pandas data preparation and EDA incrementally; build on the now-implemented SciPy/scikit-image still watershed baseline while preserving its experimental limitations.
3. Evaluate optional Cellpose, MicroSAM, StarDist, CellProfiler and CellSAM integrations on appropriate independently annotated data. All six remain research candidates. Scientific suitability, educational value, resources and permission for the intended research use guide selection. Noncommercial restrictions alone do not exclude a tool; academic-only terms still require actual eligibility.
4. Explore replaceable local Python engine adapters, original-coordinate masks, human review/correction and clearly defined morphology features. Preserve originals, untouched predictions, corrected masks and independent references separately.
5. After validation and separate approval, use scikit-learn for introductory regression and model evaluation with specimen-grouped splits, training-only preprocessing and suitable baselines. Do not treat cells from one specimen as independent biological replicates.
6. Learn from and reproduce established methods before developing original scientific algorithms or models. Future training on independently collected images must retain both new-data provenance and inherited model-license obligations.

## Boundaries that persist

Retain the modular multi-engine architecture: engines are optional, independently installed and replaceable. Keep restricted weights, datasets and credentials outside the MIT application and public build. Do not redistribute them without permission. Preserve software, model and dataset citations separately. Commercialization is not a current requirement; commercial permissions remain documented separately from permitted educational experimentation.

Validate segmentation using independent annotations, overlap and object-level metrics, count error, failure inspection and reproducible manifests. No pretrained model is assumed accurate for every specimen.

Course alignment remains cumulative: Code the Dream Python fundamentals/data structures/file handling/testing and appropriate OOP; CodePath WEB102 reusable React logic/accessibility; CodePath AI Engineering oversight, evaluation and debugging; IBM EDA and later supervised regression, cross-validation and regularization. Exact assignment and lesson requirements must be verified with course materials; this project supplements official coursework.

## Experimental classical live tracking

Local OpenCV.js contours and tentative centroid association are available for short CPU experiments, with original sampled frames and parameter/timing exports. This does not implement validated cell segmentation. Trackpy remains an optional uninstalled research candidate; independent biological validation, frame-exact offline decoding, worker processing and longer streaming retention remain future work. All previously approved AI-engine candidates and license boundaries remain.

## v0.2.0 mode boundary

Peer Web supplies the browser functionality. Peer Local adds the separately installed loopback Python engine. Future live segmentation, Cellpose/MicroSAM and other engine integrations, validated organism tracking, human boundary correction, quantitative morphology, EDA, regression and original scientific models remain research goals, not validated release claims.
