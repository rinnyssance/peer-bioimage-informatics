# Local live instance segmentation — development phase

The published v0.2.0 tag is preserved. The `codex/live-instance-segmentation` development branch adds automatic local watershed sampling; these changes are separate from the published release and hosted website. No cloud service or machine-learning weights are installed. Biological identities and trajectories are unvalidated.

## Start and operate

Use `Start-Peer.ps1 -Install` after dependency inputs change, or run the existing local Python environment with `python local_engine/server.py` and the frontend on HTTP localhost:4173 or 4183. Restart the Python process after source changes. Both pieces must come from this checkout. Public GitHub Pages cannot connect to this loopback engine. No CORS/security exception has been added.

To try this development version in a separate directory:

```powershell
git clone --branch codex/live-instance-segmentation https://github.com/rinnyssance/peer-bioimage-informatics.git peer-live-development
Set-Location peer-live-development
.\Start-Peer.ps1 -Install
```

CI runs the public examples and segmentation unit tests. The additional real-footage browser suite requires an explicitly selected local microscopy recording through `PEER_MICROSCOPY_VIDEO`; it has no synthetic fallback. Private recordings, captured frames and local review evidence are not included in the repository or uploaded to CI.

Select a camera in the acquisition toolbar and start it. In **Observe**, choose **Start Live Segmentation**, or switch to **Segment → Live sampling → Start**. **Observe** always shows the unmodified feed. **Segment → Snapshot** contains the existing still-image engine; **Track** retains OpenCV contours, recorded-video analysis and trajectories. Switch the right panel between Controls and Region inspector. Click a mask or a Measurements row to select a candidate. IDs are off by default.

Camera settings contains discovery, recording formats and resolution requests. Calibration has its own dialog. Algorithm, sampling and movement controls are in Advanced Settings. Measurements, Analysis, Captures and Diagnostics share the resizable, collapsible results drawer. Download from the single Export menu. Internal panels scroll; the desktop workspace fits the window. Drag the drawer separator or use its arrow keys. Contextual Help retains the scientific and privacy guidance.

Only one local request is in flight. The next sampling cadence is the larger of the requested interval and 1.25 times the exponentially weighted processing round-trip time; it is not a promise of 2 FPS. Original and processing PNGs share one encoding/transfer when dimensions match. Compact results omit debug images unless requested; numeric masks and required measurements are preserved. A finite adaptive timeout pauses on failure with a recovery message. A uniform/featureless frame is recorded as a failed sample and sampling continues, rather than terminating the entire run.

## Pipeline and limitations

1. Capture unchanged decoded original pixels and a separately recorded processing derivative (maximum requested width, never upscaled). Preserve the original PNG and derivative (or an explicit same-as-original reference), hashes, UTC readout, monotonic sample time, media time, dimensions and transform.
2. Select an intensity channel; normalize contrast, Gaussian smooth, adjust gamma, then fixed/Otsu/adaptive threshold. Bright interiors are foreground for stained-wall chambers. Border-connected bright background is excluded by default; an optional normalized ROI limits the specimen field. Opening can remove thin bridges; closing can join regions and should be used carefully. No option understands specimen identity automatically.
3. Connected components seed enclosed interiors once. Compact/nuclear presets use distance maxima; marker-controlled watershed proposes instances. Area filters reject implausible sizes. Advanced diagnostics display the exact last sampled preprocessing, threshold, boundary and mask images.
4. Per-mask pixel area, Crofton perimeter, circularity `4πA/P²` and major/minor-axis aspect ratio describe sampled geometry. Circularity is a digital estimate and is not artificially clamped. Shape/size values are not cell-type predictions or validated morphology.
5. A distance-gated greedy centroid matcher proposes temporal IDs. Mask IDs are per frame; temporal IDs are tentative. Competing matches, lost objects, stage movement and gaps can change identity. Velocity is suppressed for ambiguous/new/gapped matches or invalid time; µm/s additionally requires explicit calibration. A large stage shift is not organism motility.
6. Compare a low-resolution frame fingerprint continuously with the sampled frame. Remove masks from the current live feed after significant change or an age limit. Check again before displaying a delayed result. When processing cannot keep up, show the exact analyzed RGB sample paired with its mask, with a prominent **Synchronized analyzed sample — not the current live frame** label, sample time and age. Acquisition continues separately. Pause also retains this explicitly labeled analyzed sample; Observe/reset remove it. No old mask is painted on a newer live frame. Results rejected for live alignment remain in provenance and candidate measurements, with uncertain association and blank velocity. A candidate count describes that sample, not the current camera scene. This conservative image-change guard is not optical-flow registration and can miss subtle changes or reject illumination changes.

The camera remains independent of asynchronous Python requests. Canvas encoding/overlay drawing still uses browser CPU, so actual responsiveness and latency must be measured. Canceling a fetch does not interrupt an already-running Python job; the existing API has a single-job gate. A timeout pauses the client and clears masks instead of silently queueing more work.

Presets for stained plant tissue, isolated cells, fluorescent nuclei, pond-water microorganisms, pollen and custom specimens are configurable starting points. They neither identify a specimen nor guarantee whole-cell boundaries. Darkroom is only a theme. A fluorescence-looking example does not establish intensity quantification, instrument support or native high-bit-depth image analysis.

## Preserve and export

Pause before CSV/JSON export. JSON retains sampled original/processing PNGs, numeric label masks, engine/library versions, parameter sets, source hashes, geometry and calibration. CSV retains sample/object IDs, time basis, centroid, shape, displacement and conditional velocity. Sampling and segmentation records remain separate from manual observation sessions. Retention stops at 60 samples, 64 MiB serialized frames or 30,000 rows. Export before reset/closing. Nothing is automatically saved to a server or uploaded externally.

Perimeters in original pixels require isotropic processing scale; otherwise they remain empty. Centroid coordinates and area include the recorded x/y transform. Calibration is user supplied for the original video setup, never borrowed from an unrelated still image. Acquisition timestamps are browser readouts, not hardware exposure timestamps.

## Study and evaluate

Study `local_engine/segment.py` for NumPy arrays, filtering, connected components, distance transforms, watershed and region properties; `src/live-segmentation.js` for masks, Euclidean distance, association and CSV; and `LiveSegmentation.jsx` for React refs/state/effects, asynchronous sampling, generation tokens, cancellation and cleanup. NumPy/scikit-image are upstream implementations, not original Peer algorithms. Existing README citations and upstream licenses remain in force.

Exercises: vary polarity/channel on the same saved original; compare fixed/Otsu/adaptive masks; inspect how opening and closing change topology; measure rejected border components; verify CSV units in Pandas; plot sampling gaps and latency; identify invalid velocity rows. Reproduce area and one centroid manually. Keep an independent annotation set for IoU/Dice, object precision/recall and count error, with specimen-aware splits. Successful video rendering does not establish biological accuracy. Cellpose/MicroSAM and original-model development remain future research.

Live requests use a compact output profile: identical numeric masks and required measurements, without optional solidity warnings or four diagnostic-image encodings on every sample. The Diagnostics checkbox requests debug images on subsequent samples. Still results keep the full profile. A mask/measurement parity regression covers both paths.

Upstream references: [region properties and Crofton perimeter](https://scikit-image.org/docs/0.26.x/api/skimage.measure.html#skimage.measure.regionprops), [watershed and border clearing](https://scikit-image.org/docs/0.26.x/api/skimage.segmentation.html).

## Implementation study guide

- **React / CodePath WEB102:** `LiveLab.jsx` owns mode, dialog and drawer state. Props pass shared video/canvas refs to processing components. `LabUI.jsx` reuses dialogs, candidate tables, histogram and inspector. Portals relocate secondary views without duplicating engines or state. Conditional rendering hides inactive modes. Native dialog focus/Escape behavior and labeled controls support keyboard use.
- **Effects and asynchronous JavaScript:** `LiveSegmentation.jsx` keeps camera playback independent from `fetch`. Refs hold current options, generation tokens and in-flight work; state updates visible progress. Cleanup aborts pending client requests, clears timers, closes analyzed ImageBitmaps and releases camera resources. A late response cannot revive a stopped run. Aborting a request does not forcibly cancel a Python job.
- **Code the Dream Python:** `segment.py` uses validation functions, dictionaries, arrays, iteration and reusable processing stages. `test_live_segment.py` exercises invalid inputs, region morphology and compact/full result parity. Existing Python file handling and research scripts remain intact.
- **NumPy / OpenCV / scikit-image:** inspect channel arrays and normalization, compare connected components with watershed instances, and reproduce centroid means and mask area. Peer supplies orchestration; these algorithms come from credited upstream libraries. OpenCV contour tracking remains distinct from watershed instance proposals.
- **Pandas / IBM EDA and regression:** load the candidate CSV using `pd.read_csv`, group by sample, inspect missing velocity values and plot latency or area distributions. Missing values describe uncertain or unsupported measurements; do not fill them with zero. Split future datasets by independently acquired specimen/session before supervised learning. No regression or learned model is trained in this phase.
- **CodePath AI Engineering:** preserve image hashes, parameter sets, versions and independent reference masks. Use IoU/Dice plus object precision/recall and count error; rendering success and synthetic tracking tests are not model validation. Cellpose, MicroSAM, StarDist, CellProfiler, CellSAM, NumPy/Pandas/SciPy/scikit-learn and original methods remain modular future research, subject to their own licenses.

Independent exercises: add a median-latency display using retained timings; test a new specimen preset without changing the original; compare threshold methods on one unchanged microscopy frame; compute a centroid directly from `np.nonzero(mask)`; reproduce the histogram in Pandas; write a test for a late response after reset; explain why letterboxing requires coordinate offsets; check which movement rows must have blank velocity. Keep private specimen images and evidence outside public inputs.

Debugging lessons from this implementation: changing library defaults broke older tracking tests, so requested defaults now belong to the Live Lab form while the reusable library keeps compatibility. Discarding every delayed frame made the interface appear nonfunctional; pairing the result with its exact original solves display alignment without pretending it is live. A stale timer variable caused a browser-only rendering exception during refactoring; the real-footage browser test caught it even though the production bundle compiled. Build success alone is insufficient.

The pinned OpenCV.js build does not expose every C++ API. Channel selection uses `cv.split` and releases each Mat/MatVector, following the [OpenCV.js channel documentation](https://docs.opencv.org/4.13.0/de/d06/tutorial_js_basic_ops.html). A red-only fixture regression checks that a red-channel detection does not silently become a grayscale detection.
