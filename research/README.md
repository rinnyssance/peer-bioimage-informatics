# Peer: image measurement and published data starter

This is a runnable image-measurement and Pandas learning example for Peer. It combines published MCF-7 well profiles from Cytominer Gallery with a separate endpoint-based demonstration on five nuclei in a credited public microscopy image. The collection protocol, saved endpoints, annotated image and independently checked geometry make the collection method inspectable. The five-nucleus example was prepared with AI assistance; it is not a claim that the learner acquired the image or independently selected the endpoints. Peer did not collect the imported well profiles or develop their original image-analysis method.

## Collection protocol and worked example

Start with [the collection protocol](collection/PROTOCOL.md), then [the worked example](collection/WORKED_EXAMPLE.md). The example has ten lines on five nuclei, original-image coordinates, pixel distances, paired aspect ratios, and a comparison against ImageJ's Line ROI implementation. The ImageJ comparison checks identical-endpoint geometry, not the accuracy of nuclear boundaries. Physical calibration and human repeatability have not been established.

![Five-nucleus example](collection/annotated_nuclei.png)

Use [the ImageJ capture macro](collection/capture_endpoints.ijm) or [the blank observation template](collection/human_observations_template.csv) to collect your own independent session. The macro is provided for interactive use but has not been tested through the GUI. Keep your session separate from the AI demonstration. The image source, full credits and rights notice appear below.

## Run

Use Python 3.10 or newer. Open a terminal in this folder:

```powershell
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

## How this fits Peer

Add an "Import published measurements" route alongside manual image measurement. Imported records need dataset ID, source URL/version, row unit, measurement definition, aggregation and units. This starter uses a separate well-profile schema; it does not force aggregates into endpoint-based observations. Keep manual onion-cell observations as a separate experiment.

For the first learning exercise: inspect `head()`, `shape`, `info()` and missing values; explain each column; then reproduce one summary by hand. Later, select a biologically coherent subset with verified treatment metadata before comparing conditions. A full Peer interface, segmentation engine and image viewer are outside this starter.
