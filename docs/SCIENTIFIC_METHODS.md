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

**Export methods and results JSON** records the source identifiers and checksums, decoded grid, known modality (prepared images), software and component versions, resolved parameters, processing time stamp, calibration and summary measurements. The Phase 1 report is a methods record. Full-resolution mask files, full session restoration and independent reference data will use the later session schema. Side-by-side images are bounded nearest-neighbor previews and can omit thin structures.
