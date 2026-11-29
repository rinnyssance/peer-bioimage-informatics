# Experimental Live Lab tracking

Peer now uses **OpenCV.js for local CPU processing**, followed by Peer-authored distance-gated centroid association. This is classical image processing, not AI segmentation or a validated cell detector. A contour can be debris, an illumination artifact, a specimen part or several touching specimens. Counts are potential objects, not certified cell counts.

## First experiment

1. Open Live Lab, start your working microscope camera, focus and stabilize illumination. Keep the original preview visible. Record the unmodified video using the existing recording controls if you need a continuous original.
2. In Experimental object tracking choose Live camera. Set polarity (dark objects on a light background, or the reverse), contrast and brightness. The sensitivity control is a **0–255 intensity cutoff**, not a confidence score. Lower thresholds retain fewer pixels for dark objects; the relationship reverses for bright objects.
3. Set minimum/maximum contour areas in **original decoded pixel²**. Choose an association radius in original pixels per processed sample, allowed missed samples and a sampling interval. The default maximum processing width is 640 px. A smaller processing image loses detail; output coordinates are mapped back to the original image grid.
4. Leave calibration blank for pixels only, or explicitly supply µm/original pixel and its stage-micrometer reference for this camera configuration. Calibration assumes square/isotropic pixels. It is frozen per run, never copied from a different still image and never inferred from magnification. Recalibrate after camera, resolution, optics or crop changes.
5. Start tracking. Green contours/IDs are distance-gated matches, not confidence assertions. Yellow/question-mark labels indicate competing candidates or a reacquired track. Inspect the association log. Toggle overlays off at any time to inspect the original feed.
6. Pause or stop, then export both CSV and the provenance/original-frame JSON. Pause ends identity continuity; resume creates fresh IDs while retaining previous rows. Reset is destructive to this in-memory run and asks before discarding rows. Settings and source changes require reset.

## Preservation, timing and limits

- The camera stream, still captures and camera recordings are not contrast-adjusted or annotated. Processing uses copies. Each **accepted analysis sample** retains its full-resolution decoded original as PNG in the JSON export, with media time, browser readout wall time, decoded/processing dimensions, contour geometry, parameters and optional calibration. CSV exports detections and explicit missing/lost rows; empty samples remain in JSON. SHA-256 identifies each retained PNG and each input video file. Keep continuous original video and acquisition metadata separately. PNGs preserve decoded pixels, not raw sensor data or original compression bytes.
- Live browser wall time is not hardware exposure time. Video `currentTime` is a media clock, not a guaranteed frame timestamp. Live intervals are requests: processing/encoding may delay sampling and frames are skipped. No acquisition frame rate, biological velocity or tracking accuracy is inferred. File-analysis wall time is processing time; original acquisition time is unknown unless separately recorded.
- Recorded-video analysis uses paused seeks at 0, interval, 2 × interval… until duration. The actual seek/readout media time is exported. Browser decoding can map neighboring seeks to the same frame. It is reproducible within a tested browser/decoder, not a frame-exact cross-platform decoder. Finite positive video duration metadata is required; otherwise analysis stops with a clear error rather than inventing samples beyond an unknown end. Save original bytes, JSON, browser version and dependency lockfile. Repeated synthetic-video replay is tested.
- Bounds: 256 MiB input video, 40 MP/32767-side decoded images, maximum processing width 1024, 100 accepted contours per sample, 120 samples, 64 MiB retained PNG bytes and 20,000 rows. A limit stops analysis with an explicit event; it never silently drops old rows. Original PNG/base64 serialization and OpenCV heaps require additional memory beyond retained compressed bytes. This is intended for short, sparse experiments. Large images/long videos need a future worker/offline backend and streaming archive.
- Stopping, leaving Live Lab, hiding the tab, camera loss, a dimension change or processing error cancels the loop and preserves accepted samples. The existing camera cleanup still applies. Camera settings should stay fixed during a run; reset if you change them. In-flight cancelled work is discarded, so only accepted frames are exported.

## Association and scientific limitations

`src/tracking-opencv.js` converts RGBA to grayscale, applies OpenCV's linear `convertTo`, thresholds, retrieves **external contours**, computes contour area and moment centroid, and deletes every allocated Mat. Touching objects merge. Holes are not modeled; external-contour geometric area is not foreground-pixel count. Display contours are capped at 512 sampled vertices, while centroid and area use complete contours. No model is installed or trained.

`src/tracking.js` creates candidate links using Euclidean distance, sorts links shortest first and greedily assigns one detection to each active ID. It does not predict motion or solve global assignment. Multiple candidate links produce uncertainty warnings; this includes plausible merges/splits. Reacquisition after a gap is flagged. Unmatched tracks have **null coordinates**, first missing then lost after the configured count. New detections get new IDs. These rules cannot flag every identity switch. An unflagged association is still unvalidated. Camera/stage drift, crossings, out-of-plane motion and missed objects can dominate apparent trajectories.

Independent evaluation must include manually annotated representative images/videos, held-out specimens, difficult lighting, occlusions and negative controls. Evaluate object precision/recall, localization error, missed detections, false positives, ID switches, fragmentation and loss/reacquisition. If comparing masks, report IoU and Dice with an explicit matching policy. Use known calibration/timing uncertainty when reporting physical motion; do not invent error bars. Synthetic tests verify implementation behavior and are **not biological validation**.

## Study guide: follow one frame

| Concept | Actual source and exercise |
| --- | --- |
| React state/props and refs | `LiveTracking.jsx` receives the existing video/overlay refs. Explain why a tracker and retained blobs use refs while status/counters use state. Trace Start → async initialization → sample → render. |
| Async work and cleanup | Inspect the generation token after every await. Pause while OpenCV loads, leave the route during seek, then verify no late result restarts processing. Explain why a cancelled task can finish computational work without committing a sample. |
| OpenCV and image arrays | `detectContours` receives an RGBA image array. Explain rows/columns/channels, grayscale conversion, saturation during contrast adjustment, binary masks and external contours. On a copy, vary one parameter, preserve both outputs and describe false detections. |
| NumPy | `research/tracking_analysis.py:original_frame_array` decodes a retained original into an H × W × 3 `uint8` array. Inspect `shape`, `dtype`, a pixel and a sliced region. Compare `pixels.mean(axis=2)` with OpenCV's weighted grayscale: they need not agree. Never overwrite the original. |
| Contours and centroids | Trace `cv.moments`: x = m10/m00, y = m01/m00. Compare a synthetic square's expected center with the exported center. Explain why zero-area contours are excluded and why merged objects are problematic. |
| Euclidean distance and association | Read `CentroidTracker.update`, then compute sqrt((x₂−x₁)² + (y₂−y₁)²) by hand. Use the 3/4/5 trajectory test. Construct a crossing where greedy nearest-neighbor linking can switch identity; explain the ambiguity flag and its limits. |
| Pandas and time series | Run the command below on your export. Group by run/ID, sort samples and examine time differences, missing rows and uncertainty before computing displacement. The script excludes nonadjacent, uncertain, nonpositive-time steps. Do not bridge missing samples or pool independent specimens as one trajectory. |
| Testing and debugging | Run tracking tests and read the native-browser synthetic-video suite. Explain the distinction between analytic ground truth, encoded-video decoder checks and biological validation. Reproduce a threshold miss, then fix the parameter rather than weakening assertions. |

```sh
npm ci
npm run test:tracking
npm run build
npm run test:tracking-browser
python -m pip install -r research/requirements-ci.txt
python -m unittest discover -s research -v
python research/tracking_analysis.py /your/private/peer-tracking.csv --output /your/private/steps.csv
```

Use a separate environment for Python; this phase adds no Python dependency beyond the existing pinned NumPy/Pandas/Pillow environment. Code the Dream objectives include functions, dictionaries/lists, classes (`CentroidTracker`), loops, file handling, validation and tests. WEB102 objectives include props/state, refs/effects, event handling, conditional/error states and accessible controls. AI Engineering objectives include understanding a library's outputs, checking generated code, reproducible evaluation and honest limitations. IBM EDA/regression objectives remain: inspect missingness/distributions, separate specimens/sessions, avoid temporal leakage, preserve units and use held-out data before any future fitting. **No regression model or AI model is implemented here.**

## Trackpy evaluation and future engines

[Trackpy](https://github.com/soft-matter/trackpy) is a scientific Python particle-tracking toolkit. Its [walkthrough](https://soft-matter.github.io/trackpy/v0.7/tutorial/walkthrough.html) covers feature localization, linking and motion analysis. `link_df` can link supplied x/y/frame detections, allowing comparison with Peer's contour centroids without replacing acquisition. Its particle-localization assumptions suit suitable bright point-like features, not every extended or touching organism. Search range, memory, sampling, density and subnetwork complexity affect results and CPU cost. Benchmark on the same independent annotations and inspect identity changes before choosing it.

Trackpy is retained as an **optional future research adapter**, not installed or invoked. Its [BSD-3-Clause license](https://github.com/soft-matter/trackpy/blob/master/LICENSE) allows permitted educational/research use with notice conditions; use the project's current citation information when reporting results. NumPy/Pandas interoperability is educationally useful. A future local Python process can consume saved frames/detections; it must preserve timing, calibration and provenance. This evaluation is not a claim that Trackpy has passed a Peer benchmark.

The modular detection and association interfaces preserve future OpenCV workers/Python engines, Trackpy, scikit-image, Cellpose, MicroSAM, StarDist, CellProfiler, CellSAM, SciPy and scikit-learn research. Keep software, weights and data licenses distinct and restricted assets separate. No segmentation model, weights or hardware simulation was added.

## Attribution and implementation boundaries

OpenCV and its contributors provide the image-processing implementation. [TechStark/opencv-js](https://github.com/TechStark/opencv-js) packages the official OpenCV.js build with JavaScript/TypeScript integration. Peer pins **4.12.0-release.1** and records npm integrity in `package-lock.json`. The package reports its runtime originated at https://docs.opencv.org/4.12.0/opencv.js. See the retained Apache-2.0 licenses and OpenCV copyright/build record in `docs/notices/`. Reference [OpenCV contour documentation](https://docs.opencv.org/4.12.0/d5/daa/tutorial_js_contours_begin.html) for API details and [OpenCV citation guidance](https://opencv.org/about/) for publications. Peer integration installs/uses upstream APIs; it does not modify OpenCV, develop an original segmentation algorithm or claim upstream algorithms as original. Peer-authored association, UI, preservation and tests remain MIT; upstream licenses remain applicable to the bundled runtime. No upstream scientific dataset or model weights are redistributed in this feature.
