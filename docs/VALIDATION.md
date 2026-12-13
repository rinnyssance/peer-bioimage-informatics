# Scientific validation

Phase 1 uses deterministic synthetic fixtures for channel conversion, filtering, threshold polarity, constant images, border conventions, connectivity, holes, marker splitting, ring geometry, units and report JSON. Browser acceptance exercises the real worker and Workspace using generated input with a known area, then opens the ten prepared rasters and checks each worker run at its catalog dimensions. This checks integration and image identity. It supplies no biological performance estimates.

Phase 2 uses synthetic known pixel footprints, geometric transforms, intensity distributions, spatial distances, and correction replay to check numerical and editing behavior. The browser test checks image-to-table selection, analyst flags, statistics exclusion and undo, line splitting, and separate original/corrected label exports. Feature agreement with experimental or biological reference data remains to be established.

The prepared teaching fields have no independently reviewed reference masks. The nuclear-periphery adaptation remains experimental for brightfield. Use independent, modality-appropriate annotations to measure performance and retain both raw predictions and references. The existing [research geometry comparison](../research/collection/WORKED_EXAMPLE.md) compares shared endpoints with ImageJ. The existing [local evaluation](https://github.com/rinnyssance/peer-bioimage-informatics/blob/main/local_engine/evaluate.py) is a separate baseline. Neither provides accuracy for the Phase 1 workflow.

For new validation studies, freeze source hashes, calibration and reference masks before tuning. Define object match threshold and one-to-one matching policy, record uncertain regions and frame-truncated reference rules, and report object-level precision, recall, F1 and count error. Report pixel IoU and Dice separately. Document empty-reference handling and measure review disagreement where possible. Benchmark Fiji and scikit-image with matched pixel adjacency, threshold convention, padding and units. For the watershed, match the elevation map, distance metric, markers, connectivity, tie policy and watershed-line convention.

## Validation workspace

Reference polygons are drawn on the original image without displaying automatic labels in the editor. Mark the field complete only when every intended target has been annotated. This also supports an explicitly empty reference field. Changing the reference clears prior comparisons. The workspace retains up to four comparisons across different algorithm settings on the same raster and reference.

Object-level matching uses maximum-cardinality bipartite matching among pairs that meet the configured IoU threshold. Augmenting paths visit candidates in ascending prediction ID and prefer higher IoU, then ascending reference ID. This maximizes the number of matches and does not optimize total IoU. Unmatched predictions and references are false positives and false negatives. Pixel IoU and Dice compare foreground unions independently of object matching. Undefined denominators, including two empty foreground masks, display as unavailable. User-confirmed references are still subject to annotation uncertainty and review bias.

Run `python research/benchmark_scientific.py` with Peer’s pinned Python requirements and Node installed. The synthetic fixture compares Otsu threshold, square opening, and 4-connected labels with scikit-image. It keeps the synthetic foreground off the frame so it does not conflate implementations’ image-edge handling.

## Dynamic checks

The trajectory browser test verifies that the deterministic linear fixture yields an MSD of 4 px² at lag 1 s, 16 px² at lag 2 s, and an exploratory log-log slope of 2. Unit checks exercise nonuniform timestamps, uncertain identity and broken continuity, drift subtraction, axis scaling, signed turns, and tracking-reference switch and fragmentation counts. These checks are reproducible without a physical microscope.

## Phase 5 evidence

Tests check that all ten exact prepared rasters offer an adjustable profile, unmatched images have no suggested biological category, and well-separated synthetic shapes produce deterministic groups. Evidence tests cover scope validation, explicit unknowns, merge conflicts and feature validity; browser acceptance exercises grouping and exports. The ten teaching fields are a visual collection without independent labels across multiple acquisitions. No biological classifier is fitted. A future classifier evaluation needs reviewed labels, class representation across independent specimen groups, acquisition-held-out performance and an abstention policy.
