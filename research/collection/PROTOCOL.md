# Collection protocol v1.0

## Purpose and scope

Collect paired straight-line length and width estimates from visible nuclei in an existing microscopy image. This demonstrates image-based observation and coordinate measurement. The worked example uses nuclei from CellProfiler's ExampleHuman DNA channel, provided by Jason Moffat, rather than onion cell outlines. It is separate from the imported MCF-7 well averages. It does not demonstrate microscope acquisition, specimen preparation, segmentation accuracy or a representative biological study.

## 1. Preserve the source

Use `images/raw/AS_09125_050116030001_D03f00d0.tif` without resaving, resampling, cropping or changing its pixels. Record image ID, source URL, original filename, version, hash, license and channel before measurement. The manifest identifies the upstream pipeline that maps d0 to DAPI-stained DNA. Do not infer a cell line or treatment from the filename. Record the observation session date separately from the unknown acquisition date.

The original is a 512 x 512, 8-bit grayscale image. Coordinates use the original image's top-left origin, x to the right and y downward. Coordinates can be fractional visual estimates; extra decimal digits do not imply subpixel biological accuracy. At display scale s and canvas offset (ox, oy), convert a screen click to `x = (screen_x - ox) / s`, `y = (screen_y - oy) / s`. For a crop, add its original origin. Never calculate distance in enlarged display pixels.

## 2. Define eligibility and selection before measuring

An eligible nucleus is fully inside the field, separated from neighbors, and has a boundary visible enough to place both lines. Exclude clipped objects, touching or overlapping nuclei, and objects whose diffuse/saturated signal prevents a consistent boundary choice. Retain exclusion IDs and reasons. Brightness alone does not define eligibility.

For this teaching example, use only the five preselected nuclei N01-N05 labeled in `annotated_nuclei.png`. These were chosen for visibility in one convenient area, not sampled randomly. N02 is nearly round, making its orientation ambiguous; retain it with that quality note rather than implying a uniquely defined long axis. The example endpoints are unreviewed AI choices, not ground truth.

For a new biological experiment, replace this convenience selection with a rule fixed before viewing results: select non-overlapping fields systematically, scan each field in a fixed order, and measure all eligible objects until a predefined target is reached. Record all candidates and exclusion reasons. Separate specimen, field and object IDs; repeated measurements of a nucleus do not become new biological samples.

## 3. Define length, width and the boundary

Use the midpoint of the visible fluorescence-to-background transition consistently. Blurred boundaries make these estimates uncertain. Length is the visually estimated longest straight boundary-to-boundary chord through the nucleus. Width is a boundary-to-boundary chord approximately perpendicular to length at its midpoint. These are operational manual line definitions, not fitted-ellipse axes or a segmented area. For a nearly circular nucleus, fix the length direction vertically, record that convention, and place width horizontally.

Draw length first, then width, on the same object. Use original coordinates, retain all four endpoints, record the observer and session, and label quality and notes. If two endpoints cannot be placed consistently, exclude the measurement with a reason. A line must have distinct endpoints inside the original image.

## 4. Calibration and units

This example has no verified physical scale, so record pixels and leave `um_per_px`, `distance_um` and `calibration_id` blank. Never use objective magnification alone to derive micrometers. If a future image provides a validated reference of physical length L spanning D original pixels, use `um_per_px = L / D`, with both values positive, and link the reference and calibration record to that exact image. If x and y have unequal pixel sizes, calculate `sqrt((dx*sx)^2 + (dy*sy)^2)` and retain both scale factors rather than using one scalar. A calibration change creates a new derived result; it must not rewrite raw endpoints.

## 5. Collect your own observations in ImageJ

1. Open the original TIFF in ImageJ. Check the filename and 512 x 512 dimensions against the manifest. Use Analyze > Set Scale to clear physical calibration and confirm pixel units.
2. Locate N01-N05 using the annotation, then hide the example lines while placing your own endpoints. Use a consistent zoom and display contrast. Keep the original pixels unchanged.
3. Run `capture_endpoints.ijm` using Plugins > Macros > Run. Enter your own observer ID and a new session ID. It prompts for ten straight-line selections and exports coordinates and pixel distances. Save to a new file, such as `human_01_endpoints.csv`; preserve the AI demonstration files. Alternatively fill the supplied blank template with original-image coordinates and the same metadata.
4. Record quality and ambiguous boundaries in your lab notes; the minimal macro does not collect these fields. Do not present its session as complete without those notes. Stop and record an exclusion if an assigned object cannot be measured confidently.
5. Repeat at least three nuclei in a separate session without viewing your earlier lines or values. Keep both sessions. Compare absolute differences and relative differences, documenting the denominator. Choose an acceptable repeatability rule before reviewing the differences. Do not invent or fill in a repeatability result.

The capture macro is supplied for interactive use and has not been exercised through the ImageJ GUI in this package. Its output needs review. No human collection session has yet been performed.

## 6. Calculate, validate and preserve

For each line, calculate `distance_px = sqrt((x2-x1)^2 + (y2-y1)^2)`. Require finite coordinates, in-bounds endpoints and positive distance. Pair one LENGTH and one WIDTH by image and object ID; flag repeated types instead of averaging them silently. Calculate aspect ratio only when both lines are valid and width is positive. Preserve raw endpoints separately from derived results. Keep the manually measured data separate from published well-profile averages.

Run `python measure_example.py` and `python -m unittest -v`. The bundled ImageJ reference comparison uses identical endpoints to check arithmetic only. Agreement cannot validate the boundary choices, selection method, calibration or biological interpretation.

## 7. Report honestly

Report five nuclei from one field, ten example lines, pixel units, convenience selection, ambiguous edges and AI-prepared annotations. Avoid population estimates and treatment comparisons. Describe your own measurements only after completing and retaining your own session. Suggested lab-note fields: observer, session date, image ID/hash, zoom/display settings, candidate ID, eligibility, exclusion reason, boundary convention, endpoint coordinates, quality note and repeatability findings.

Sources and complete credits are in the root README. Protocol and measurement code are original Peer additions prepared with AI assistance.
