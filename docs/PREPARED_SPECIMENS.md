# Prepared microscopy collection

Open Library → Prepared slides and select a thumbnail to open its field in Research Workspace. Peer preserves the bundled raster for measurements, exports and segmentation. The same workspace supports digital zoom and pan, measurement lines, optional manual calibration, saved observations and CSV or JSON export.

Each entry includes a proposed observation and a reading. These use manually reviewed image structures and the existing adjustable segmentation tools. Default segmentation settings are exploratory starting points. The current workflow reports candidate regions and generic geometry. It supplies no predicted biological identities or validated counts for these fields.

## Experimental scientific-workflow profiles

The scientific workflow offers a starting profile when Workspace has verified the prepared image ID and encoded checksum. Applying it is optional and the resulting parameters remain editable. An uploaded image can use the general candidate workflow without assigning a specimen type. Profiles use the credited acquisition metadata and visible structures in the exact teaching field, with scientific readings linked in the app.

| Field | Starting target and approach | Specific review concern |
| --- | --- | --- |
| Onion epidermis | Elongated rectangular interiors, bright adaptive threshold and closing | Dark wall breaks and stained spots can fragment interiors. Review possible nuclear regions visually. |
| Cheek epithelium | Dark candidate nuclear regions in the red channel, locally thresholded | Pointer, circular field boundary, and overlaps can swamp nuclear candidates. |
| Peripheral blood | Dark isolated cellular profiles; fill pale centers and inspect distance markers | Central pallor and overlapping discs can change apparent boundaries. Darker stained structures and debris require separate review. |
| Leaf stomata | Dark pore candidates after local illumination correction in unstained brightfield | Paired guard cells, pores, and background ridges are different structures. Nuclear visibility is unverified. |
| Onion root tip | Dark nuclear or chromosome regions with candidate separation | Walls and stained fragments can mimic a nucleus; segmentation cannot establish mitotic stage. |
| Bacterial morphology | Dark elongated rod profiles by channel and global threshold | Adjoining chains and the printed scale annotation need review; no separate nucleus is expected for the credited prokaryote. |
| Paramecium | Contrast-based complete body outlines with hole filling | Internal detail and partial or overlapping bodies can fragment masks. A single still supplies no motion data. |
| Skeletal muscle | Locally thresholded elongated fiber regions and orientation review | Possible striations and dark internal profiles can produce extra detections. Many fibers reach the edge. |
| Pollen | Bright darkfield grain candidates, hole filling and distance markers | A rim, overlapping grains, and partial grains may yield misleading candidate boundaries. |
| Maize stem | Locally thresholded vascular bundle candidates within organized tissue | Ground tissue, section perimeter and printed scale bar can all become candidates. Exclude the bar during review. |

The profiles give no assumed physical size or species inference. Use the documented maize scale bar, a separately verified calibration, or pixel units. Printed labels and optical magnification alone do not define the scale of the bundled raster. The current prepared fields provide no independently reviewed object labels for training or performance estimates.

## Attribution and image limits

The catalog records the credited title, creator, license, source file, dimensions and SHA-256 of both the source and the bundled file. Pixel coordinates in Peer always refer to the bundled raster. The image files retain their individual licenses. The MIT license covers Peer’s application code. When sharing an adapted image, retain the source attribution, license and modification notice, and follow the applicable share-alike terms.

| Prepared field | Image credit | License |
| --- | --- | --- |
| Onion epidermis | [Mccloughlin](https://commons.wikimedia.org/wiki/File:Onion_epidermis_high_power.jpg) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Human cheek epithelial cells | [Aholderfield](https://commons.wikimedia.org/wiki/File:Microscopic_Image_of_Human_Cheek_Cells.jpg) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Human peripheral blood smear | [Microrao](https://commons.wikimedia.org/wiki/File:Peripheral_blood_smear.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Leaf epidermis and stomata | [Emilio Ermini](https://commons.wikimedia.org/wiki/File:Leaf_epithelium,_stomata_and_guard_cells.jpg) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Onion root tip and mitosis | [UAF Center for Distance Education](https://commons.wikimedia.org/wiki/File:Onion_skin_mitosis_20x_magnification_-_uafcde.jpg) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| Bacterial morphology | [Dr Graham Beards](https://commons.wikimedia.org/wiki/File:Bacillus_subtilis_2.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Paramecium | [MTadey](https://commons.wikimedia.org/wiki/File:Param%C3%A9cium_caud%C3%A1tum.jpg) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Skeletal muscle tissue | [Berkshire Community College Bioscience Image Library](https://commons.wikimedia.org/wiki/File:Muscle_Tissue_Skeletal_Muscle_Fibers_(40153601630).jpg) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Pollen grains | [Juan Carlos Fonseca Mata](https://commons.wikimedia.org/wiki/File:Pollen_-_Dark-field_microscopy.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Plant stem cross-section | [Jon Houseman and Matthew Ford](https://commons.wikimedia.org/wiki/File:Zea_Mays_stem.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

Five files exceed the still segmentation size budget at their original resolution. Peer downsampled and JPEG-encoded those files without cropping. The full-resolution sources are linked in the catalog. This is a public teaching collection, with one field per specimen and no independently reviewed masks.

## Physical scale

The source for the maize stem states that the dark horizontal scale bar represents 1.4 mm. On the unchanged bundled JPEG, the bar occupies pixel columns 1183–1374 through its center at row 1280. The recorded outer edges are x=1182.5 and x=1374.5, giving 192 pixels and a nominal 1400/192 µm per pixel. The displayed scale uses this source-derived scalar with the current digital zoom. This relies on square pixels and the source bar’s stated scale. It has no independently measured calibration uncertainty.

The other fields start uncalibrated. Their optical magnification, where documented, describes the acquisition and is never used to infer physical pixel size. Pixel-based measurements remain available. For physical work on your own image, use a documented pixel size or a known reference. See the [collection protocol](../research/collection/PROTOCOL.md).

### Calibrate with a stage micrometer

1. Capture the stage micrometer at the same objective, camera resolution, optical settings and acquisition crop used for the specimen. Retain the calibration frame and the micrometer’s marked interval.
2. Open the calibration frame in Workspace. Use **New line** to place endpoints at corresponding positions on two clearly visible graduations. Span several intervals when possible. Enter their total physical distance in the calibration controls and apply the reference line.
3. Repeat the measurement on a separate set of graduations. Record any disagreement before carrying the scale across, and check horizontal and vertical scales separately if pixel spacing could differ.
4. Open the matching specimen, enter the measured µm/pixel using **Pixel size**, and record the calibration frame, objective and acquisition settings as its source. Keep the original calibration frame with the exported session. Recalibrate after an acquisition change. The current Workspace scalar is appropriate only when x and y pixel spacing agree.

## Implementation and validation

Peer already has React/Vite workspaces, original-raster measurements, browser and optional loopback segmentation, browser-local Library storage, an experimental region inspector and versioned session exports. The prepared catalog adds hash-pinned images, source-specific starting settings, a guided observation for each field and source-bar calibration when documented. The release policy lists every bundled image explicitly.

| Scientific capability | Status across the ten prepared fields |
| --- | --- |
| Visual reference and guided manual observation | Available |
| Generic candidate segmentation and geometry | Experimental, with user review needed for each image |
| Calibrated physical measurement | Source bar on the maize field; nine fields start in pixels |
| Validated segmentation, counts, object labels and image recognition | Not evaluated |
| Manual split and merge, notebook export, and exploratory grouping | Available in the scientific workflow |
| Supervised recognition | Evidence collection available; training and independent testing require reviewed acquisitions |

Future studies can use the validation workspace to obtain independently reviewed reference data for each field and use axis-specific calibration in scientific runs. Segmentation, counting and classification require separate validation. Educational references explain structures and methods. They do not provide calibrated decision thresholds or establish biological identity from these images.
