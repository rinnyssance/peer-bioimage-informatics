# Worked example: collect measurements from five nuclei

## What was done

An AI assistant visually inspected the CC0 ExampleHuman DNA image supplied by Jason Moffat through the CellProfiler examples repository and chose two endpoint pairs for each of five isolated nuclei. Ten endpoint-based line measurements were calculated in the original 512 x 512 image coordinate system. These are illustrative visual estimates, not expert annotations, learner-collected observations, or the original paper's measurements. The full collection method is in [PROTOCOL.md](PROTOCOL.md).

The source image is unchanged. Its SHA-256 is `2751ba667c4067c5d30817cff004aa06f6f6287f1cdbb5b8c9c6a500308cb456`. `image_manifest.json` records the pinned source revision, image provider, channel evidence, rights statement and visualization transformation. The source TIFF, upstream attribution notice and repository license are included in the package. Complete scholarly and software credits are in the root README.

## Find the objects and retain the observations

![Original image and five annotated nuclei](annotated_nuclei.png)

The left panel locates the example region in the full field. The right panel retains original-image coordinates. Solid amber lines indicate length and dashed cyan lines indicate width. The five nuclei are a convenience selection for learning, not a representative sample. N02 is nearly round; its vertical length direction is a stated convention rather than a uniquely identifiable major axis. All example quality labels remain `ILLUSTRATIVE_UNREVIEWED`.

`demo_endpoints.csv` preserves every endpoint, object ID, source URL, annotation date, observer label and quality note. `results/demo_measurements.csv` adds distances without replacing those endpoint choices. Blank calibration fields mean physical units are unavailable, not zero.

## Calculate one measurement by hand

For N01 LENGTH, endpoints are (47, 75) and (59, 66):

```text
dx = 59 - 47 = 12 pixels
dy = 66 - 75 = -9 pixels
distance = sqrt(12^2 + (-9)^2) = 15 pixels
```

Its WIDTH runs from (50, 66.5) to (56, 74.5), giving `sqrt(6^2 + 8^2) = 10` pixels. Both lines have the same midpoint, and their direction vectors have dot product `12*6 + (-9)*8 = 0`, so this example width is perpendicular. Its paired aspect ratio is `15 / 10 = 1.5`. Fractional coordinates express an endpoint estimate; they do not establish half-pixel biological accuracy.

## Results

| Nucleus | Length (px) | Width (px) | Paired aspect ratio |
| --- | ---: | ---: | ---: |
| N01 | 15.000 | 10.000 | 1.500 |
| N02 | 14.000 | 13.000 | 1.077 |
| N03 | 13.153 | 9.996 | 1.316 |
| N04 | 14.422 | 10.817 | 1.333 |
| N05 | 13.416 | 11.180 | 1.200 |

The CSV files retain unrounded computed values. These manual chord ratios are separate from fitted-ellipse measurements and the imported MCF-7 well means. Five nuclei from one field do not support a population-level claim. No missing biological values were imputed, and no micrometers were inferred.

## Independent arithmetic check

ImageJ 1.54q's own Line ROI implementation was run against the same ten endpoint pairs. All ten agreed with Python within 1e-9 pixels; the maximum observed absolute difference was 0 pixels. The exact values are in `results/imagej_geometry_comparison.csv`, with software version, binary hash and verification scope in `results/imagej_reference_manifest.json`.

This is a geometry reference check, using ImageJ's API in headless mode. It is not a second observer, a repeatability experiment, a GUI capture test or evidence that the selected boundaries are correct. No microscope acquisition, physical calibration, independent human measurement or repeatability assessment has been performed.

To reproduce the Python outputs from the package root:

```powershell
python measure_example.py
python -m unittest -v
```

To rerun the optional ImageJ comparison with a JDK 11+ and a separately obtained ImageJ JAR:

```powershell
java '-Djava.awt.headless=true' -cp 'path/to/ij.jar' collection/VerifyImageJ.java
```

The reference harness reads the generated example measurement CSV. A later ImageJ version should be recorded rather than silently treated as the original runtime. No ImageJ binary is distributed here.

## Complete your own collection session

Open the original TIFF in ImageJ, follow the protocol, and run `capture_endpoints.ijm` or fill `human_observations_template.csv`. Use your own observer ID and a new session ID. Preserve the example and your independent session separately. Record boundary and quality notes, then repeat at least three objects in a second session without viewing earlier values. Only after doing that can the public project describe those observations as collected by you. The interactive macro still needs a human GUI run and review.

Suggested public-project description now: "Includes a credited microscopy image, a documented collection protocol, an AI-prepared five-nucleus endpoint example and an independently checked measurement calculation, alongside analysis of published well profiles." Add a claim of personal data collection only after retaining your own session.
