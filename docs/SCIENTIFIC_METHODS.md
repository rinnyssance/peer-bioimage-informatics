# Scientific methods

In Research Workspace, load a PNG or JPEG, then choose **Scientific workflow**. A still transferred from Live Lab can be processed through the same entry point. Use **General candidates** for an unfamiliar image, or **Experimental boundary band** for a geometric rim hypothesis. Adjust polarity and inspect the threshold and labels beside the original. Advanced parameters expose filtering, illumination correction, topology, watershed and calibration.

The workflow architecture follows Miura et al.'s components, collections and workflows model. The worker verifies the encoded SHA-256, image dimensions and decoded RGBA8 SHA-256 against Workspace before processing. Processing uses the original coordinate grid. Color-management and quantization happen during browser decode, and the resulting digital numbers (DN) are instrument- and encoding-dependent. Transparent pixels contribute their decoded RGB values. Use a fully opaque scientific acquisition when intensity matters. Creative Lab display transforms and the Workspace histogram are outside this worker pipeline.

## Calibration

Three choices are available for a run. Workspace inherits the image-specific scalar calibration with its original reference. Pixel units leave physical fields empty. Independent axis spacing accepts positive µm/px or nm/px and requires evidence linked to the current acquisition checksum. This preserves the calibration of existing observations and older sessions.

For calibrated lengths, a vector with pixel offsets Δx and Δy has length √((Δx·sₓ)² + (Δy·sᵧ)²). One foreground pixel contributes sₓ·sᵧ µm², so area is pixel count times that product. The isotropic special case uses s². These are planar calculations. Neither the workflow nor its report calculates volume.

For a verified stage micrometer or scale bar, measure known intervals at the acquisition settings and divide each known distance by the pixel span along its axis. A single horizontal scale bar gives the horizontal spacing. Reuse it on the vertical axis only with evidence of square pixels. For documented anisotropic metadata, transcribe both axis values and identify the source. Record the camera, objective, crop and binning with the evidence. Recalibrate when acquisition geometry changes. Magnification alone supplies no pixel spacing.

## Boundary-band method

Select a channel, reduce noise with Gaussian blur, threshold by the chosen method, optionally refine the mask or separate touching candidates, and filter labeled foreground by area and frame contact. Dilate and erode the retained union mask using the same square radius. Subtract the eroded mask from the dilated mask to obtain an inner-plus-outer band. The report measures the union area, total original-channel DN and arithmetic mean original-channel DN. Neighboring bands can overlap and contribute only once. Band intensity can include material outside candidates, and frame clipping can truncate the outer band.

Chapter 2 implements a nuclear-periphery fluorescence workflow. Peer adapts its morphological construction as an experimental mask in a two-dimensional browser raster, including light-microscopy images. Establishing a nuclear envelope or membrane boundary requires modality-appropriate independent reference annotations. A touching or overlapping projection can contain insufficient information for separation, even when several markers are available.

## Methods export

**Export methods and results JSON** records the source identifiers and checksums, decoded grid, known modality (prepared images), software and component versions, resolved parameters, processing time stamp, calibration and summary measurements. The Phase 1 report is a methods record. For archived labels and reference data, use the scientific session export described below. Side-by-side images are bounded nearest-neighbor previews and can omit thin structures.

## Object review and quantitative measurements

Open **Quantitative object review** under a completed run. Select a candidate in the overlay or select its table row. The overlay supports zoom and pan for close inspection; table buttons support keyboard selection. Candidate IDs identify labels within a run. The original automatic map stays available while corrections operate on a second map.

Choose a polygon to add or redraw an object, or use a two-point line to split a selected object. A split must leave two connected parts using the run’s topology. Merge keeps the selected ID, while splits and additions allocate a new ID. Polygon edits preserve other object labels and reject overlaps. Undo replays earlier corrections against the original labels. Review labels and exclusion flags are researcher inputs, and neither changes the source image. Export corrections before closing the workflow or starting another run.

Detailed measurements are calculated from the corrected label map on the native raster, using original-channel digital numbers. In the boundary-band preset the original Phase 1 summary describes the union band; the object table describes the labeled interiors. CSV exports include source identity, individual values, and statistical inclusion. The separate labels JSON preserves the original and corrected maps as base64-encoded little-endian unsigned 32-bit values in row-major order; zero is background. It records the correction journal and processing setup. This is a label export, with full analysis-session import and restoration planned separately.

The statistical panel supports inclusive filters on several measured features at once. An unavailable feature value falls outside a configured filter. Exclusion flags and filter rules affect statistics while leaving the object table and labels available for review. The worker supports detailed review for up to 2,000 candidates. For denser fields, increase the minimum candidate area or use a more appropriate segmentation setup. The underlying Phase 1 previews remain available.

## Workflow and session files

Export a workflow JSON to reuse its settings on another image. To archive a run, export a scientific session. The session embeds the source raster, software and parameters, calibration, original and corrected label maps, edit journal, reference polygons and mask, recorded validation comparisons, per-object measurements, and researcher-entered notebook. The original is a PNG or JPEG data URL. Masks encode full-resolution row-major labels as base64 unsigned 32-bit little-endian values. The label PNG export supports automatic, corrected, and completed reference maps. It packs labels losslessly as R + 256·G + 65,536·B, with opaque pixels and black background.

Open the same original in Workspace before restoring a scientific session. The engine rechecks the acquisition, reruns the workflow, replays corrections and compares the recomputed automatic and corrected map checksums. Reference polygons and notebook fields are then loaded. Archived comparison metrics remain in the session document. Revalidate to produce current comparisons in the active workspace. Session restoration requires the same scientific workflow engine version. The exported working copy and CSV support reproducibility alongside the original instrument file. TIFF or volumetric intake requires a separate workflow.

## Exploratory grouping and researcher annotations

Prepared profiles are optional and attach only to a verified, credited raster. Their identifier and version are saved with workflow settings and methods. The workflow remains general-purpose for unknown inputs. The [prepared collection](PREPARED_SPECIMENS.md) describes the targets and expected failure modes for each field.

Within a corrected label map, **Exploratory morphology groups** standardizes the selected finite measurements using their within-image mean and population standard deviation. Constant features are skipped. Objects marked excluded or uncertain and those with missing values are omitted. K-means uses deterministic farthest-first initialization in object-ID order, nearest-centroid assignment and up to 50 iterations. Group identities, the original-coordinate color overlay, and the measurement scatterplot describe feature similarity within this image. The group report records the settings, scaling, memberships, centroids, correction count and convergence status. Different acquisition conditions, feature selections and values of k can change the grouping.

**Feature evidence and labels** keeps specimen, tissue, cellular structure, morphology and motion annotation tasks separate. Researcher-supplied labels and explicit unknowns use source and run identifiers, a measured feature snapshot, reviewer provenance and an independent specimen or acquisition group. JSON files can be combined across acquisitions subject to record-ID conflict checks. CSV supplies tabular feature values. Scientific sessions include records associated with the current raster; trajectory evidence is separately exportable from the tracking workspace. A future supervised study should evaluate on held-out acquisition or specimen groups, compare simple baselines, and use researcher-reviewed evidence before considering any biological identification.
