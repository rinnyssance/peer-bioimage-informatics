# Biological boundary review — local still-frame watershed

This phase adds visible processing evidence and a CPU-only **scikit-image instance-segmentation adapter**, with no learned weights. It preserves the original image, camera acquisition metadata, parameters and optional calibration. It does not certify that every instance is a biological cell.

## Peer Local setup and mode boundary

See [Windows installation and startup](WINDOWS.md). `Start-Peer.ps1 -Install` prepares a pinned isolated Python3.12 environment and a verified frontend, then launches localhost4173 plus Python4174. Subsequent starts use `Start-Peer.ps1`. For manual development, localhost4173/4183 are the approved API origins. Peer Web uses its browser engine and does not probe localhost. The methods below describe the separate Python engine. No API security rule is relaxed for hosted pages.

The visible interface version is v0.2.0, Experimental Research Preview; the scientific local development engine version is `peer-watershed-live-2026-11-29.2` for reproducibility. OpenCV.js tracking needs no Python process. Still watershed needs the additional local CPU process, without a GPU or model weights.

## Diagnosing a zero contour result

A working camera can supply frames to a successfully initialized OpenCV runtime while no contours survive the chosen polarity, threshold and size filters. Processing evidence displays original/preprocessed/threshold/contour images, readout counts and raw/rejected/accepted detections. Connected stained walls do not automatically identify separate biological cells. Use suitable still-frame watershed parameters and inspect the resulting mask rather than interpreting zero detections as proof that no cells exist.

## Segment a captured microscopy frame

1. In Live Lab start the microscope, stabilize focus/illumination and **Capture still frame**. Preserve the original video separately if you need continuous acquisition.
2. Click **Segment a still frame** near the heading. Choose **Use latest captured frame**; its acquisition metadata is copied with the original. Alternatively open a local PNG/JPEG/WebP. Uploaded files retain their original encoded bytes, but acquisition time is unknown unless supplied in the source record.
3. For dark blue stained walls around light interiors use **Stained walls / light cell interiors** and the red intensity channel. Red often separates blue stain from pale interiors in this particular image; it is not a universal stain model. For suitable fluorescent nuclear objects use the bright compact-object preset. A nucleus mask does not identify the cell membrane.
4. Leave scale blank for pixels, or explicitly supply µm/original pixel and a reference for this exact frame/setup. No scale is borrowed from an unrelated still. The code assumes isotropic pixels. If the image was cropped/resampled outside Peer, document that transformation and recalibrate.
5. Segment. Inspect **Original, Preprocessed, Threshold, Individual boundaries, Instance masks, Boundaries on original**. Change opacity for visibility. Select an ID in the dropdown or click the rendered canvas to inspect a region. All IDs are scoped to the exported run and are not persistent identities across separate images.
6. Review irregular regions, edge effects, empty results and suspected merges/splits. Change parameters and rerun; previous output remains explicitly associated with its saved parameters until replaced.
7. Export **originals + masks + provenance**, the cell-candidate CSV and the numeric 16-bit label PNG. JSON preserves original encoded image, canonical decoded PNG, SHA-256, acquisition/source metadata, parameters, engine/library versions, optional scale, warnings and exact label RLE. Background label is 0; positive labels are separate candidate instances.

The loopback API binds only to 127.0.0.1, checks Host and approved local frontend Origins (4173/4183), accepts bounded JSON/PNG requests, limits concurrent jobs and saves no uploaded files. The frontend sends a still only after an explicit Segment click. GitHub Pages can still host measurement/acquisition/tracking, but cannot supply this local Python process; remote origins are intentionally not allowed by the API.

## Scientific meanings

| Method | What Peer does | What it cannot imply |
| --- | --- | --- |
| Contour detection | OpenCV finds curves around binary foreground components after grayscale/contrast/threshold processing. | A contour may surround connected walls, debris or several cells. |
| Semantic segmentation | A threshold supplies a binary foreground/background mask. | It does not distinguish touching instances or establish biological class. |
| Instance segmentation | Scikit-image watershed assigns separate positive integer labels to seeded regions. | IDs are proposals, not validated cell identities. Bright nuclear masks are not whole cells. |
| Temporal tracking | Experimental centroid association links sampled detections over time. | Still-image mask IDs are not automatically tracked; crossings, merges and gaps can change tracking identity. |

The stained-wall preset seeds each connected enclosed bright chamber once, then floods a gradient elevation under the foreground mask. Its main separation comes from visible walls: missing walls can merge cells and are not reconstructed. The compact preset can boost dim objects with gamma correction and fills intensity holes (a nucleus-specific assumption); then it seeds distance-transform maxima and floods negative distance to split suitable touching objects. Thresholding, smoothing, size filtering and border removal can omit real objects. External/inner boundaries describe the proposal masks on the original pixel grid, not a proven membrane location. No uncertainty probability is fabricated; every instance is flagged for review and specific geometric warnings are added where applicable.

Processing uses browser-decoded 8-bit RGB; it is not a native high-bit-depth TIFF/OME microscopy pipeline. Original encoded uploads are retained, but decoding can quantize color/intensity. Maximum segmentation input is 4 MP, 4096 pixels per side, 12 MB canonical PNG / 18 MB JSON request. No silent image downsampling occurs. CPU time and memory depend on image size/seed count; NumPy float arrays, distance transforms, labels, JSON and original/canvas copies require substantially more memory than the encoded file. Start with a 640 × 480 capture. A 90-second browser timeout cancels the UI request; an already-running Python calculation may finish in memory before the engine becomes available again. No continuous live neural inference is implemented.

## Real microscopy evidence and attribution

Public screenshots use only credited example imagery. Independently collected microscope images, recordings, sessions and local review/evaluation media remain outside the public source/build allowlists.

The public example is a derivative of **Fluo-N2DH-GOWT1**, Cell Tracking Challenge (2025), v1, [DOI 10.5281/zenodo.15608211](https://zenodo.org/records/15608211), **CC-BY-4.0**. Source microscopy credit: **Dr. E. Bártová**, Institute of Biophysics, Academy of Sciences of the Czech Republic, Brno, as credited by the [CTC dataset page](https://celltrackingchallenge.net/2d-datasets/). These are GFP-GOWT1 mouse stem-cell **nuclei**, not the user's stained sample. The included full-size sequence01 frame002 PNG has a documented intensity remapping to uint8; no spatial transform is applied. `assets/gowt1-attribution.json` records source hash, changes, license and dataset metadata. Reported source pixel size/time interval do not apply to the user's microscope.

The local recorded-video demonstration re-encodes twelve genuine recorded time-series frames in their original order, with no invented motion. Its accelerated 4 fps playback is illustrative; original acquisition steps are five minutes. JPEG/VP8 encoding changes decoded intensities, so use original TIFFs and source timing for scientific analysis. Original raw sequence and manual masks remain in the local review workspace; the public build includes only the explicitly approved example PNG and attribution.

[Scikit-image and contributors](https://github.com/scikit-image/scikit-image) implement watershed, filters and morphology. Cite Stéfan van der Walt, Johannes L. Schönberger, Juan Nunez-Iglesias, François Boulogne, Joshua D. Warner, Neil Yager, Emmanuelle Gouillart, Tony Yu and the scikit-image contributors (2014), *scikit-image: image processing in Python*, PeerJ 2:e453, [doi:10.7717/peerj.453](https://doi.org/10.7717/peerj.453). The [watershed tutorial](https://scikit-image.org/docs/0.26.0/auto_examples/segmentation/plot_watershed.html) explains the marker/distance method. Peer authors the parameter validation, local API, preservation, interface and evaluation adapter; it does not claim these scientific algorithms as original or modify upstream source. Existing OpenCV/TechStark, dataset and research credits remain.

## Independent evaluation and limitations

The local evaluation uses **upstream manual GT segmentation masks**, not the ERR_SEG/silver labels or model predictions. The checked GOWT1 frames have sparse positive references (two in example frame002 and one each in frames007/008). Unannotated background contains real nuclei, so whole-image precision, full cell-count error and whole-foreground Dice/IoU are **not identifiable** from those sparse references. The evaluation adapter computes one-to-one IoU/Dice for the annotated positive objects and recall at a stated IoU cutoff, with scope recorded in the local report. The initial Otsu preset missed both dim reference nuclei. Gamma 0.4 and threshold 0.3 were selected on example frame002 after inspecting its references; the example loader records that parameter-development choice. Updated checks use previously uninspected frames007/008 from the same sequence, which are not independent biological specimens. The initial failure and updated object-level overlaps are both retained. It does not treat unannotated objects as false positives or claim accuracy on the user's tissue.

Before biological use: collect independent manual masks for the actual specimen, record annotator/protocol and ambiguous/excluded regions, separate parameter-development images from held-out specimens, then evaluate foreground IoU/Dice, object precision/recall, count error and boundary error under a documented matching rule. Use fully annotated valid regions for precision/counts. For tracking, separately evaluate ID switches, fragmentation, loss and timing. Do not transfer performance from fluorescent nuclei to stained tissue interiors. No biological accuracy or certification is claimed here.

## Study guide and exercises

- **NumPy / Python fundamentals:** Follow `local_engine/segment.py` from encoded PNG → RGB H × W × 3 array → selected channel → boolean mask → integer labels. Inspect dtype, shape, slicing and mask indexing. Explain why the original remains unchanged. Trace functions, dictionaries, loops, exceptions and explicit input bounds; contrast the small stateless API with the existing JS tracker class.
- **OpenCV:** Follow `tracking-opencv.js`: grayscale, linear contrast adjustment, binary threshold, `findContours`, moment centroid and mapping back to the original grid. Compare its displayed threshold with watershed's foreground; they are separate pipelines with different parameters. Explain the zero-contour result on connected stained walls.
- **Watershed:** On a copy of one real frame vary channel, threshold, size range and seed distance one at a time. Save every parameter set. Explain which errors are caused by foreground omission, merged chambers, over-splitting or border exclusion. Do not call a visually attractive overlay ground truth.
- **React / WEB102:** Trace props (`still`, `active`), source/result state, canvas refs, effects, image decoding, fetch/abort and stale-generation guards in `CellSegmentation.jsx`. Explain how canvas selection reverses CSS scaling into original pixel coordinates and how opacity changes display only. Test keyboard selection and both themes at a narrow viewport.
- **Pandas / IBM EDA:** `local_engine/evaluate.py` returns a DataFrame of annotated-object overlaps. Group by frame and annotation scope; inspect missed objects before averages. Avoid conflating nuclear and cell-interior areas or combining repeated frames as independent biological replicates. Keep calibration and missingness explicit.
- **ML / AI Engineering:** This is an unsupervised classical image-processing baseline, not trained inference. A learned Cellpose/MicroSAM/StarDist adapter would require appropriate weights, licensed data, device/version records and specimen-specific evaluation. Preserve the approved CellProfiler, CellSAM, NumPy/Pandas/SciPy/scikit-learn research direction; no weights are installed in this phase. Explain training versus parameter tuning and why frames from one sequence are not independent held-out specimens.
- **Testing / Code the Dream:** Run the unit tests, inspect a saved real result, reproduce its mask from the same PNG and parameters, then deliberately try a constant image, unavailable service and invalid size range. Identify the error message and retained originals rather than suppressing the failure.

```powershell
npm test
npm run test:live
npm run test:tracking
npm run test:release
& '.venv\Scripts\python.exe' -m unittest discover -s research -v
& '.venv\Scripts\python.exe' -m unittest discover -s local_engine -v
npm run build
npm run test:boundary-browser
```

The real-image browser acceptance invokes the actual Python API and verifies masks, views, IDs, selection, opacity and responsive rendering. Extra local evidence uses the microscope frame and a genuine CTC video when their explicit test paths are supplied. Synthetic regression tests remain useful, but are not the acceptance evidence for biological boundaries.

For the development branch's local live-sampling capabilities, see [Live Segmentation](LIVE_SEGMENTATION.md). The published v0.2.0 tag remains unchanged.
