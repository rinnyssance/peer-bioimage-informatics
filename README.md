# Peer — v0.2.0

**A closer look at life.**

Open the Library’s **Prepared slides** to explore ten credited microscopy fields in Workspace. Each field has source and licensing details plus a guided observation. See [the prepared specimen catalog and methods](docs/PREPARED_SPECIMENS.md).

**v0.2.0 — Experimental Research Preview (prerelease).** Peer is an open-source bioimage informatics workbench by Erin J Moore, developed with AI assistance for scientific education, independent research and computational biology experimentation. **Biological segmentation and tracking have not been scientifically validated.** This is not a clinical instrument.

> **Live Lab:** choose **Segment → Live sampling → Start Segment & Track** to outline candidate regions and follow them across browser camera samples. Pause and select **Save run to Library**. Captured stills and finished recordings are saved automatically in this browser. See [operation and methods](docs/LIVE_SEGMENTATION.md).

> **Sunday pilot development:** Creative Lab adds independent display presets. Sketchbook Studio also docks in Workspace, Analysis and Live Lab. Read the [pilot walkthrough and font credits](docs/PILOT.md).

## PEER Explore · Offline lab

Open [the living laboratory](explore/index.html) from a local checkout in a browser. Keep the explore folder together. See [activity notes and credits](explore/README.txt). The illustrated teaching activities are separate from the deployed workbench. Use Research notebook to mark observations and export your records.

## Quick start

1. In Workspace, choose **Quick start**. Open a PNG or JPEG, connect a camera through Live Lab, or choose **Guide me through onion epidermis**. Press Escape to close the dialog. End guide leaves your work intact.
2. Inspect a complete structure. With a known reference, use **Calibrate scale**. Otherwise keep pixel units. Choose **Measure a structure** and click two endpoints or enter coordinates in the keyboard form.
3. Enter your Observer ID, describe the boundary in **Observation note**, and choose **Save measurement**. Review the new row in Measurements.
4. **Save session** downloads the image and records for **Open session**. **Export all CSV** downloads rows for a spreadsheet. Verify downloads before leaving. Save separate scientific sessions from the scientific workflow.
5. For optional analysis, open **Scientific workflow**. Settings update the automatic proposals. Compare outlines against the source and review limitations before interpreting counts.

**Intensity display** maps decoded RGB luma to a temporary preview. Choose **Standard view** to return to your display adjustments or **Original image** to hide adjustments and overlays. See [UI guidelines and testing](docs/UI_UX_GUIDELINES.md).

## Peer Web and Peer Local

| Capability | Peer Web | Peer Local |
| --- | --- | --- |
| React/Vite Ivory and Darkroom interface | Yes | Yes |
| Local image upload, two-point measurements and physical calibration | Yes | Yes |
| Observation records, CSV, compatible JSON sessions and example datasets | Yes | Yes |
| Browser-visible camera discovery, preview, full decoded-frame capture and recording | Yes, on HTTPS with permission | Yes, on localhost with permission |
| OpenCV.js contrast/threshold contours and experimental centroid tracking | Yes, CPU in browser | Yes |
| Scikit-image watershed still-frame instance proposals | Requires local installation | Yes, optional local Python API |
| NumPy, SciPy, Pandas and Pillow scripts | Available as source; need Python locally | Yes |
| Automatic sampled instance segmentation and tentative tracking | OpenCV.js on device | Scikit-image through the loopback API |
| Local Library for captured stills, recordings and analysis runs | Browser storage | Browser storage |
| Learned AI segmentation and validated organism tracking | Future research | Future research |

Peer Web is the static hosted application. Peer Local is the same browser application served on an approved localhost origin, with an additional loopback-only Python process. Public pages use the browser engine and do not probe or send images to a localhost API. The API host/origin rules are unchanged; public hosting is not an API origin.

Open [Peer Web](https://rinnyssance.github.io/peer-bioimage-informatics/). For a reproducible local installation, use the [v0.2.0 experimental prerelease](https://github.com/rinnyssance/peer-bioimage-informatics/releases/tag/v0.2.0) and its tagged source.

## Scientific workflow

In Research Workspace, load an image and choose **Scientific workflow**. Run a general candidate analysis or the experimental boundary-band preset. Compare the original with preprocessing, masks, labels and outlines and export the methods JSON. Open **Quantitative object review** to inspect candidate features, correct labels, filter statistics and export measurements plus the original and corrected label maps. The browser worker verifies the native-resolution raster and supports original images up to 4 MP with a 4096 px side limit. Existing live acquisition and segmentation remain available.

Open **Validation workspace** to annotate the original and compare automatic results with independent references. Scientific sessions archive settings, native labels, corrections, reference annotations, and the research notebook. In Live Lab, open **Analysis → Trajectory analysis** for movement statistics, MSD and motion exports.

Prepared images offer optional field-specific starting settings. Quantitative object review supports exploratory morphology groups and linked scatterplots. Feature evidence lets reviewers record labels or unknowns for later independent evaluation.

See [scientific methods](docs/SCIENTIFIC_METHODS.md), [algorithms](docs/ALGORITHMS.md), [validation](docs/VALIDATION.md), [datasets](docs/DATASETS.md), [references](docs/REFERENCES.md), the [implementation plan](docs/SCIENTIFIC_UPGRADE_PLAN.md), [roadmap](docs/ROADMAP.md) and [changelog](CHANGELOG.md).

## Windows quick start

Install Git, Node.js (22.18 verified; supported 20.19+ or 22.12+) and Python **3.12**, then open PowerShell in the directory where you want to keep the project:

```powershell
git clone https://github.com/rinnyssance/peer-bioimage-informatics.git
Set-Location peer-bioimage-informatics
git switch --detach v0.2.0
.\Start-Peer.ps1 -Install
```

After the first installation, use `.\Start-Peer.ps1`. Keep its terminal open; **Ctrl+C stops the two processes it owns**. It opens http://127.0.0.1:4173/#/live. No camera starts automatically. The launcher checks pinned dependency inputs, builds from the public allowlist, starts the static frontend (4173) and Python API (4174), and fails on occupied ports without stopping another service. The `-Install` flag installs locked npm packages and the pinned Python requirements into `node_modules` and `.venv`.

See [Windows installation and troubleshooting](docs/WINDOWS.md), including manual startup and PowerShell policy restrictions. The commands select the v0.2.0 tag; the main branch can contain later development.

For **browser-only development**:

```powershell
npm ci
npm run dev
```

Use the URL Vite prints (default 4173; an existing development process may use 4183). Do not run two Vite processes for the same checkout. A static production build uses `npm run build` and `npm run preview`. Hash routing and relative bundled assets support GitHub Pages project-subdirectory hosting.

## Actual application screenshots

![Ivory research workspace](docs/ui/after-ivory.png)
![Darkroom research workspace](docs/ui/after-darkroom.png)

Workspace screenshots show [Onion epidermis high power.jpg](https://commons.wikimedia.org/wiki/File:Onion_epidermis_high_power.jpg) by Mccloughlin, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), scaled in the viewer. The Live Lab and watershed images below document the earlier interface.

![Live Lab in Ivory, camera stopped](docs/screenshots/live-lab-ivory.png)
![Live Lab in Darkroom, camera stopped](docs/screenshots/live-lab-darkroom.png)

Live Lab screenshots show the actual interface with the camera stopped; no instrument connection or live specimen is fabricated.

![Local watershed on a credited microscopy example](docs/screenshots/watershed-example.png)

The watershed screenshot shows **unvalidated nucleus proposals**, not whole-cell membranes or an accuracy claim. Data credit: Dr.E.Bártová and Cell Tracking Challenge, Fluo-N2DH-GOWT1, CC-BY-4.0; full attribution and transformation history below. No private microscope image, recording or session is included in these screenshots. Darkroom changes appearance, not imaging modality.

## Current scientific workflows

- **Measurement:** use original browser-decoded image coordinates at any zoom; calibrate via a known reference line or µm/pixel (nm/pixel also accepted). Magnification and display zoom do not establish physical scale. Each saved observation retains its own historical calibration/provenance.
- **Records:** specimen/sample/object/observer identifiers, timestamps, source and notes; searchable/sortable records; traceable CSV and JSON session import/export. Existing valid session versions1/2 remain compatible with explicit provenance checks. Save originals and downloads; browser draft recovery is best effort.
- **Acquisition:** browser camera discovery and reported settings, Start/Stop, still PNG capture/measurement transfer, local video recording/download, permission/error handling and cleanup on route/tab departure. Compatibility depends on the browser, driver and camera. Capture dimensions are decoded video dimensions, not a claimed sensor maximum. Reported frame rate is not measured scientific timing.
- **OpenCV tracking:** contrast/threshold, size filtering, contours, tentative IDs/centroids/trajectories, loss and ambiguity reporting, CSV/provenance/original-sample exports, recorded-video interval sampling, and visible original/preprocessed/threshold/contour diagnostics. See [tracking methods and limits](docs/TRACKING.md).
- **Local still segmentation:** scikit-image watershed proposes cell interiors or nuclei under explicit presets. It supplies unique per-run masks/IDs, original/preprocessed/threshold/boundary/mask views, selection, opacity and metadata/mask/CSV exports. A nucleus is not a whole cell; a light chamber is not always one cell. See [methodology and limitations](docs/SEGMENTATION.md).
- **Research examples:** published well-level profiles remain separate from manual lines, segmentation masks and individual-cell claims. The collection protocol, worked example, Python scripts, manifests and independent identical-endpoint ImageJ geometry comparison are retained.

No learned segmentation weights or ML models are installed. Continuous live segmentation, boundary editing, validated motility, native high-bit-depth TIFF/OME processing, quantitative fluorescence/3D analysis, hardware-trigger timing and clinical certification are not implemented. Independent manual annotations and representative held-out specimens are required before biological accuracy claims. Sparse reference masks cannot establish full-image precision or cell-count accuracy.

## Data handling and reproducibility

Peer Web performs acquisition, measurement, experimental segmentation and tracking in the browser. No microscopy images are sent to an external service by application code. **Peer Local segmentation sends a selected still only to127.0.0.1:4174 after an explicit request**; that API saves no uploads and makes no external inference request. All actual lab media and sessions should be kept outside this repository.

Downloads are the durable backup. Same-tab sessionStorage checkpoints omit image pixels, are size-limited and can fail or disappear. New image uploads are bounded to20MB/40MP; measurement sessions use an explicit96MB UTF-8 budget with independent limits. Tracking retains at most120 samples/64MiB original PNGs with bounded rows/contours. Still segmentation is limited to4MP/4096 pixels per side and uses browser-decoded8-bit RGB. Parameters, time basis, image hashes and optional calibration are exported. Hashes detect changes relative to metadata; they do not authenticate authorship or biological truth.

The deny-by-default [release policy](release-policy.json) separately lists approved Git source and static assets. Builds start clean, disable automatic public/.env loading, account for Vite-generated assets through a manifest, and verify a complete receipt. Private datasets, recordings, sessions, credentials, weights, development reports and temporary files are excluded. Only explicitly credited published research examples are allowed. `.gitignore` is an additional convenience, not the public-artifact policy.

## Technology, licenses and attribution

Peer-authored application code, adapters and documentation remain **MIT licensed**; see [LICENSE](LICENSE). Upstream software and datasets retain their own terms. AI assistance is disclosed; this project does not claim the learner independently wrote every component or collected published data.

- React/React DOM/Scheduler: Meta Platforms, Inc., affiliates and contributors; React Router: React Training, Remix, Shopify and contributors; Vite: Evan You and contributors. MIT and transitive notices are retained in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt). Playwright: Microsoft and contributors, Apache-2.0, retained LICENSE/NOTICE.
- OpenCV algorithms: OpenCV and contributors; pinned browser packaging: **TechStark/opencv-js contributors**, `4.12.0-release.1`. Apache-2.0 licenses, upstream build/copyright provenance and bundled zlib, Protobuf and FlatBuffers notices are in [OpenCV license and provenance](docs/notices/OpenCV-LICENSE.txt). Peer calls upstream APIs and supplies integration/association logic; it does not claim OpenCV algorithms as original.
- Scikit-image and contributors: retained [BSD/component notices](docs/notices/scikit-image-LICENSE.txt). Cite Stéfan van der Walt, Johannes L.Schönberger, Juan Nunez-Iglesias, François Boulogne, Joshua D.Warner, Neil Yager, Emmanuelle Gouillart, Tony Yu and the scikit-image contributors(2014), *scikit-image: image processing in Python*, PeerJ2:e453, [doi:10.7717/peerj.453](https://doi.org/10.7717/peerj.453). NumPy and SciPy developers, the Pandas development team, and Pillow contributors (building on Fredrik Lundh/Secret Labs' PIL) retain their respective licenses/citation guidance. Python packages are separately installed, not redistributed as web assets.
- **Dr.E.Bártová**, Institute of Biophysics, Academy of Sciences of the Czech Republic, Brno, and **Cell Tracking Challenge**: *Fluo-N2DH-GOWT1*(2025), v1, [doi:10.5281/zenodo.15608211](https://zenodo.org/records/15608211), [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). The included full-size frame002 has a documented intensity remapping, with no spatial transform; [original hash, changes and source metadata](assets/gowt1-attribution.json) are retained. This example and its screenshot inherit CC-BY-4.0, not MIT.
- Trackpy and its contributors are credited as an evaluated, optional future BSD-licensed research candidate. Cellpose, MicroSAM, StarDist, CellProfiler and CellSAM remain approved future research options, not installed segmentation engines in v0.2.0. Software, weights and data rights must be assessed separately. Commercialization is not a current requirement.

Full published-data authors, revisions, hashes, methodological citations and original notices are retained in the research credits below; no endorsement by upstream authors is implied.

## Tests and contribution

```powershell
npm ci
npm test
npm run test:live
npm run test:tracking
npm run test:mode
npm run test:release
.\.venv\Scripts\python.exe -m unittest discover -s research -v
.\.venv\Scripts\python.exe -m unittest discover -s local_engine -v
.\.venv\Scripts\python.exe -m unittest discover -s tests -p 'test_*.py' -v
npm run build
npx playwright install chromium ffmpeg
npm run test:browser
npm run test:react-browser
npm run test:phase1c-browser
npm run test:live-browser
npm run test:tracking-browser
npm run test:boundary-browser
npm run test:hosted-browser
npm run verify:artifact
```

Python prerequisites and environment setup are in [Windows instructions](docs/WINDOWS.md). Browser tests use temporary output by default; put any `PEER_TEST_OUTPUT_DIR` outside public source/build inputs. The real-image boundary suite invokes the actual local API and credited microscopy; optional private/recorded-video cases use explicit local fixture paths. Hosted-origin emulation verifies public controls without deploying a site. Synthetic regressions test implementation behavior, not biological accuracy.

See [contributing](CONTRIBUTING.md), [educational study guide](docs/EDUCATION.md), [future roadmap](docs/ROADMAP.md), [release notes](docs/RELEASE_NOTES_v0.2.0.md) and [approval/CI/Pages plan](docs/RELEASING.md). The visual direction follows the approved Ivory/Darkroom designs with original interface logic and botanical SVG work; speculative instrument claims were not adopted.

## Complete research credits and source documentation

The following attribution is retained from the research starter. The original starter lives in research/. Links below resolve from the application root; the standalone research README retains instructions relative to its own directory. The two data sources, full publication author lists, exact revisions, hashes, rights notices, and limits are preserved.

---

# Peer: image measurement and published data starter

This is a runnable image-measurement and Pandas learning example for Peer. It combines published MCF-7 well profiles from Cytominer Gallery with a separate endpoint-based demonstration on five nuclei in a credited public microscopy image. The collection protocol, saved endpoints, annotated image and independently checked geometry make the collection method inspectable. The five-nucleus example was prepared with AI assistance; it is not a claim that the learner acquired the image or independently selected the endpoints. Peer did not collect the imported well profiles or develop their original image-analysis method.

## Collection protocol and worked example

Start with [the collection protocol](research/collection/PROTOCOL.md), then [the worked example](research/collection/WORKED_EXAMPLE.md). The example has ten lines on five nuclei, original-image coordinates, pixel distances, paired aspect ratios, and a comparison against ImageJ's Line ROI implementation. The ImageJ comparison checks identical-endpoint geometry, not the accuracy of nuclear boundaries. Physical calibration and human repeatability have not been established.

![Five-nucleus example](research/collection/annotated_nuclei.png)

Use [the ImageJ capture macro](research/collection/capture_endpoints.ijm) or [the blank observation template](research/collection/human_observations_template.csv) to collect your own independent session. The macro is provided for interactive use but has not been tested through the GUI. Keep your session separate from the AI demonstration. The image source, full credits and rights notice appear below.

## Run

Use Python 3.10 or newer. From the application root, enter the research directory first:

```powershell
Set-Location research
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe analyze.py
.\.venv\Scripts\python.exe measure_example.py
.\.venv\Scripts\python.exe -m unittest -v
```

The supplied `data/processed` and `collection/results` files are already generated. Running the two Python scripts regenerates the well-profile exports and endpoint-derived example from their bundled, checksum-verified sources. Neither script requires a network after dependencies are installed. Python 3.10+ is sufficient for those scripts; the optional ImageJ reference check additionally requires a JDK 11+ and ImageJ's `ij.jar`, neither bundled.

## What a row means

Each source row is one experimental well. The source authors averaged measurements over matched cell, nucleus and cytoplasm objects by plate and well. The original source file contains 632 wells and 518 columns. This starter chooses the first 24 wells after lexicographic sorting by plate and well, retaining four measurements and their original column names. This is a deterministic convenience subset for learning, with no claim of experimental representativeness. It mixes experimental conditions; it is not a controlled treatment comparison.

The subset contains **well averages**, not individual cells, individual images, endpoint coordinates or independently sampled organisms. It must remain separate from the PRD's manual line-measurement table. No cell IDs, image IDs, treatment labels or calibration values are fabricated.

| Column | Meaning | Unit |
| --- | --- | --- |
| Image_Metadata_Plate | Source plate identifier | text |
| Image_Metadata_Well | Source well identifier, unique within plate | text |
| Cells_AreaShape_Area | Mean segmented cell area in that well | pixel squared |
| Nuclei_AreaShape_Area | Mean segmented nucleus area in that well | pixel squared |
| Nuclei_AreaShape_MajorAxisLength | Mean major-axis length of equivalent-moment nuclear ellipses | pixel |
| Nuclei_AreaShape_MinorAxisLength | Mean minor-axis length of equivalent-moment nuclear ellipses | pixel |
| peer_exclusion_reason | Peer validation findings, empty if none detected | text |

These are CellProfiler feature definitions, not manually drawn length/width lines. Units follow the [CellProfiler measurement documentation](https://cellprofiler-manual.s3.amazonaws.com/CellProfiler-3.0.0/modules/measurement.html#measureobjectsizeshape). The precise source runtime version has not been independently reproduced. No pixel-to-micrometer scale is supplied or inferred. No individual-cell aspect ratio is calculated: a ratio of well means would not equal the mean of cell ratios.

## Files and analysis

- `data/raw/ljosa_jbiomolscreen_2013_per_well_mean.csv.gz`: original compressed file, unchanged.
- `source_manifest.json`: exact download URL, Git commit, retrieval date, SHA-256 and transformation list.
- `analyze.py`: independent Peer import, validation and descriptive analysis code.
- `test_analyze.py`: tests for source preservation, deterministic selection, duplicate identifiers, missing columns and invalid measurements.
- `data/processed/published_well_subset.csv`: 24 selected well profiles, with validation findings retained.
- `data/processed/excluded_wells.csv`: invalid selected rows and reasons; headers remain present if empty.
- `data/processed/descriptive_summary.csv`: counts, missing values, mean, median and range for the four features across valid wells.
- `data/processed/validation.json`: source dimensions, selected/excluded counts and checksum verification.
- `notices/`: unchanged upstream license and author metadata.

Missing, nonnumeric, infinite and nonpositive selected measurements are flagged. Inconsistent nuclear axes are flagged. Duplicate plate/well keys and missing identifiers fail with an explicit error. A well with any invalid selected feature is excluded from all four summaries, while its row remains in the subset and exclusion export. No values are imputed. Means across wells give each included well equal weight; the file does not provide the cell counts needed for cell-weighted means. Numeric checks do not establish biological quality or segmentation accuracy. This example does not reproduce the paper's treatment prediction, normalization or quality-control results.

## Full credit and attribution

### Immediate data source and workflow authors

**Cytominer Gallery**, maintained in the [cytomining/cytominergallery repository](https://github.com/cytomining/cytominergallery). The upstream package lists **Tim Becker, Allen Goodman, Claire McQuin, Mohammad Rohban and Shantanu Singh** as authors, with **Shantanu Singh** as creator/maintainer. **Allen Goodman and Shantanu Singh** authored the "Analyze single-cell data" vignette documenting these per-well mean profiles. Their upstream workflow uses **CellProfiler** image measurements and **cytominer** aggregation. Peer uses the published output and methodological description; it does not copy or run their R implementation.

Exact source revision: `05d496f1e0bb80a9f887ae8ea0e47181ade179ff`. [Published measurement file](https://raw.githubusercontent.com/cytomining/cytominergallery/05d496f1e0bb80a9f887ae8ea0e47181ade179ff/inst/extdata/ljosa_jbiomolscreen_2013_per_well_mean.csv.gz). [Source aggregation method](https://raw.githubusercontent.com/cytomining/cytominergallery/05d496f1e0bb80a9f887ae8ea0e47181ade179ff/vignettes/single_cell_analysis.Rmd). Downloaded November 28, 2026. SHA-256: `f723a6f78bf66ce7713226c890eb499a2687f22bc095968d5043f6a40e7847ee`.

### Original biological experiment

Peter D. Caie, Rebecca E. Walls, Alexandra Ingleston-Orme, Sandeep Daya, Tom Houslay, Rob Eagle, Mark E. Roberts, Neil O. Carragher (2010). **High-Content Phenotypic Profiling of Drug Response Signatures across Distinct Cancer Cells**. Molecular Cancer Therapeutics. https://doi.org/10.1158/1535-7163.MCT-09-1148

### Published image analysis and profiling study

Vebjorn Ljosa, Peter D. Caie, Rob ter Horst, Katherine L. Sokolnicki, Emma L. Jenkins, Sandeep Daya, Mark E. Roberts, Thouis R. Jones, Shantanu Singh, Auguste Genovesio, Paul A. Clemons, Neil O. Carragher, Anne E. Carpenter (2013). **Comparison of Methods for Image-Based Profiling of Cellular Morphological Responses to Small-Molecule Treatment**. Journal of Biomolecular Screening, 18(10), 1321-1329. https://doi.org/10.1177/1087057113503553

### Broad Bioimage Benchmark Collection

Vebjorn Ljosa, Katherine L Sokolnicki, Anne E Carpenter (2012). **Annotated high-throughput microscopy image sets for validation**. Nature Methods. https://doi.org/10.1038/nmeth.2083

### CellProfiler software

Anne E Carpenter, Thouis R Jones, Michael R Lamprecht, Colin Clarke, In Han Kang, Ola Friman, David A Guertin, Joo Han Chang, Robert A Lindquist, Jason Moffat, Polina Golland, David M Sabatini (2006). **CellProfiler: image analysis software for identifying and quantifying cell phenotypes**. Genome Biology. https://doi.org/10.1186/gb-2006-7-10-r100

### Rights and notices

Cytominer Gallery supplies a BSD-style license with copyright held by **Broad Institute, Inc. (2015)**. Its complete notice is retained byte for byte in `notices/cytominergallery-LICENSE.txt`, alongside its author metadata. The published profile file is included from that repository with this notice. The [BBBC021 source page](https://bbbc.broadinstitute.org/BBBC021) separately identifies the original images and ground truth as copyright **AstraZeneca Pharmaceuticals**; this starter includes no BBBC021 images or ground-truth label files and does not claim those materials are covered by the repository software license. The separate ExampleHuman TIFF has the CC0 source notice described below. Source ownership is retained; Peer claims no ownership of the published measurements. No endorsement by the authors, Broad Institute, AstraZeneca or CellProfiler is implied.

### Worked-example image: Jason Moffat and colleagues

**Jason Moffat** provided the ExampleHuman microscopy images distributed by the **CellProfiler examples maintainers and contributors**. The upstream ExampleHuman README explicitly states that these images are **CC0**. Its full attribution and license statement are preserved in `notices/ExampleHuman-README.md`. The repository's separate BSD-3-Clause notice is retained in `notices/CellProfiler-examples-LICENSE.txt`. No CellProfiler pipeline code is incorporated into Peer's Python implementation.

Jason Moffat, Dorre A. Grueneberg, Xiaoping Yang, So Young Kim, Angela M. Kloepfer, Gregory Hinkle, Bruno Piqani, Thomas M. Eisenhaure, Biao Luo, Jennifer K. Grenier, Anne E. Carpenter, Shi Yin Foo, Sheila A. Stewart, Brent R. Stockwell, Nir Hacohen, William C. Hahn, Eric S. Lander, David M. Sabatini, David E. Root (2006). **A lentiviral RNAi library for human and mouse genes applied to an arrayed viral high-content screen.** Cell, 124(6), 1283-1298. [DOI](https://doi.org/10.1016/j.cell.2006.01.040). The upstream notice uses author initials; the paper credits are retained in full here.

Image: `AS_09125_050116030001_D03f00d0.tif`, [exact source at commit 4972b59e670a4ae96c3d453803c92eeff378d054](https://raw.githubusercontent.com/CellProfiler/examples/4972b59e670a4ae96c3d453803c92eeff378d054/ExampleHuman/images/AS_09125_050116030001_D03f00d0.tif). [Channel-mapping pipeline](https://github.com/CellProfiler/examples/blob/4972b59e670a4ae96c3d453803c92eeff378d054/ExampleHuman/ExampleHuman.cppipe). Retrieved November 28, 2026. `collection/image_manifest.json` records the image hash and transformations. The original TIFF is unchanged; the annotated PNG is a Peer-derived visualization with a crop, labels and lines. The selected objects are nuclei, not whole cells. This image is a separate source from the MCF-7 well profiles.

### ImageJ reference and method documentation

Credit **Wayne Rasband and the ImageJ contributors** for ImageJ, whose Line ROI implementation provides the independent geometry reference. Caroline A. Schneider, Wayne S. Rasband, Kevin W. Eliceiri (2012). **NIH Image to ImageJ: 25 years of image analysis.** Nature Methods, 9, 671-675. [DOI](https://doi.org/10.1038/nmeth.2089).

The protocol and original Peer capture macro use the documented [ImageJ Analyze/Measure and Set Scale behavior](https://imagej.net/ij/docs/guide/146-30.html) and [ImageJ macro functions](https://imagej.net/ij/developer/macro/functions.html). ImageJ is distributed as public-domain software, as described in its [source repository](https://github.com/imagej/ImageJ). ImageJ itself is not bundled. Runtime version and JAR hash for the performed comparison are recorded in `collection/results/imagej_reference_manifest.json`.

### Peer additions and software dependencies

Peer adds the Python loaders, numeric checks, deterministic well-profile subset, collection protocol, visually estimated demonstration endpoints, annotated figure, interactive capture macro, geometry reference harness, descriptive exports, tests and documentation. These additions were prepared with AI assistance and have not been scientifically validated by the original authors. Transformations are recorded in `source_manifest.json` and `collection/image_manifest.json`; original published measurements and image pixels are preserved.

The analysis uses [pandas](https://pandas.pydata.org/) by the pandas development team and contributors, [NumPy](https://numpy.org/) by the NumPy developers and contributors, and [Pillow](https://python-pillow.github.io/) by Alex Clark and contributors, building on the Python Imaging Library by Fredrik Lundh and Secret Labs AB. The annotated scientific figure was prepared with [Matplotlib](https://matplotlib.org/) by John D. Hunter and the Matplotlib development team and contributors (Hunter, 2007, [DOI](https://doi.org/10.1109/MCSE.2007.55)); Matplotlib is not needed to run the supplied analysis. Dependencies are installed separately and retain their own licenses and citation guidance. No other repository's implementation was copied. The Stitch ZIP provided visual context only; its sample values, institutional claims and citations are not used as scientific evidence here.
