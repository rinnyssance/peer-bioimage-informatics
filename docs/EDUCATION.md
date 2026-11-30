# Learning from the v0.2.0 implementation

Peer supplements coursework; exact assignment requirements still come from official course material. Distinguish AI-assisted code, credited upstream algorithms, example annotations and independently collected work.

| Objective | Actual implementation | Independent exercise |
| --- | --- | --- |
| Code the Dream fundamentals | Python functions, dictionaries/lists, loops and validation in `local_engine/segment.py`; CSV/JSON/file handling in `research`; appropriate classes in HTTP handler/tracker; unittest suites | Trace one image from bytes to NumPy labels. Reproduce one calculation by hand and add a meaningful invalid-input case. |
| WEB102 React | Props/state/refs/effects, reusable controls, canvas selection, async decoding/fetch, conditional Peer Web/Local UI and cleanup | Explain why the mode gate follows the API allowlist. Verify keyboard candidate selection and a narrow layout without removing scientific controls. |
| CodePath AI Engineering | Review generated/integrated code, inspect source and failure states, compare a classical baseline against independent annotations | Explain why a nucleus mask is not a whole-cell mask and why a promising screenshot is not an accuracy evaluation. |
| IBM EDA | Pandas tables, missing values, distributions and annotated-object overlaps with explicit sampling/units | Inspect sparse-reference coverage before computing an average. Keep repeated frames grouped by specimen/session. |
| IBM regression / future ML | Preserved roadmap for training-only preprocessing, specimen-aware splits, cross-validation and simple baselines | Design a leakage-safe split before fitting any future model. No regression model is implemented by this release. |

## Dependency management and build systems

`package.json` declares the application/version and commands; `package-lock.json` pins resolved npm versions/integrity. `npm ci` reproduces that resolution rather than rewriting it. `local_engine/requirements.txt` pins the tested Python environment; `.venv` keeps it separate from system/coursework environments. Compare those pins with the general research requirements and explain reproducibility versus a supported version range.

`scripts/build.mjs` starts from a clean, explicitly staged source tree, disables automatic public and environment-file loading, lets Vite bundle approved inputs and enumerates generated assets through a manifest. Explain why recursively copying a research directory would violate the file boundary even when its public examples are legitimate.

## Tests, CI and publication

Unit tests check geometry, sessions, provenance, media helpers, association, mode gating, scientific Python and launcher ownership. Browser suites exercise actual decoding, interaction, camera/recording fixtures, real microscopy/API results, subdirectory hosting and hosted-origin behavior. Synthetic tests validate known implementation contracts; real-image tests demonstrate integration; representative independent annotations are needed for biological validation.

CI repeats installation, tests, build and artifact verification before retaining an artifact. Pages is manual-only, defaults to no publication and requires the approved full commit SHA to match the run. It re-verifies downloaded artifact/source bytes before deployment. Local actionlint checks workflow syntax; it cannot establish that hosted CI or GitHub deployment succeeded. After an approved push, inspect the exact commit's hosted run/jobs/artifacts before any publication.

## Windows process ownership and error handling

`Start-Peer.ps1` checks prerequisites and pinned install-input hashes, builds and invokes `scripts/start-local.py`. The Python coordinator binds no public interface, refuses busy ports and starts only its two owned children. On Windows it closes owned process trees because a virtual-environment interpreter can have a redirector child. Ctrl+C follows the cleanup path. Explain why stopping every `python.exe` or every port owner would be incorrect.

Use `-NoBrowser -SmokeSeconds 3` to inspect the startup lifecycle. Change an installation input in an isolated exercise and predict the receipt mismatch. Do not change machine-wide execution policy to avoid reading an error; use the documented manual commands when scripts are restricted.

## Licenses, reproducibility and public/private boundaries

MIT applies to Peer-authored work. OpenCV/TechStark, scikit-image and other dependencies retain their notices. CC0 ExampleHuman data, BSD-noticed published well profiles and CC-BY-4.0 CTC imagery have separate provenance. Software, model weights and training data are distinct rights layers. Future noncommercial models can be useful when their actual educational/research terms permit the intended use; restricted assets must remain separately installed.

Preserve originals, hashes, calibration, acquisition/source time basis, parameter sets, engine versions and untouched/corrected masks separately. A hash is not proof of authorship or biological identity. Exported private sessions, microscope images, recordings, new annotations, weights and reports stay outside public repository/build inputs. The explicit allowlist is the publication boundary; ignore rules and credential-pattern scans do not replace content review.

See [measurement protocol](../research/collection/PROTOCOL.md), [tracking study guide](TRACKING.md), [watershed methodology](SEGMENTATION.md), [Windows setup](WINDOWS.md) and [future research roadmap](ROADMAP.md).
# Unified workstation exercises

Save an open microscopy image to Library, then reopen it after a reload. In
`src/specimen-library.js`, trace how an IndexedDB transaction writes the small
searchable catalog entry and the validated session together. Explain why a
failed write should leave neither record behind. Export the session before
clearing browser storage or switching to a new origin.

Compare the encoded-image SHA-256, calibration reference and measurement rows
in an export before and after reopening. The session preserves the full image.
The Library thumbnail is a convenience preview. Try saving two sessions of
the same image under different collection names and explain why an image hash
and a Library entry ID serve different purposes.

Open **Segment active image** in Workspace. Trace the original image bytes into
the loopback watershed request in `CellSegmentation.jsx`. Compare results
after changing the intensity channel. The original raster and manual endpoint
coordinates stay fixed. Candidate regions require independent review.

Change brightness or invert the preview, then use Original and Split to compare
the same region. Open the derivative JSON and check the operation order,
parameter values and source hash. Undo and redo an adjustment, save the
specimen, and confirm the final recipe survives reopening. Use the original
image and its independent calibration for quantitative measurements.
