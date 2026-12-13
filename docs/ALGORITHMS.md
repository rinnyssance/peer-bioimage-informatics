# Scientific workflow algorithms

All items are experimental for biological interpretation. Validation status refers to numeric and integration checks in [Validation](VALIDATION.md). Start with the least preprocessing that yields interpretable masks and compare each enabled stage to the original.

| Component | Mathematical method and controls | Use and limitations |
| --- | --- | --- |
| Channel | Red, green or blue sample, or rounded 0.299R + 0.587G + 0.114B | A color channel can isolate contrast. Display RGB DN are not a calibrated fluorescence intensity. |
| Gaussian | Separable sampled Gaussian at σ in px, truncated at ±ceil(3σ), replicated edges, rounded to 8-bit | Reduces high-frequency noise. Blurs thin boundaries and nearby candidates. |
| Median | Median in a square radius with replicated edges | Reduces isolated impulse noise. Small structures can disappear. |
| Local illumination | Average of the clipped square window. Subtraction uses I − mean(local) + 128. Division uses I × mean(global) / mean(local), leaving a zero-mean neighborhood unchanged. Results clip to [0,255]. | Choose a radius larger than structures of interest. Dense structures can contaminate the background estimate. |
| Contrast stretch | Linear min–max mapping to [0,255], with constant channels copied | Improves global contrast. Saturated or isolated extreme samples can dominate. |
| Adaptive equalization | Tile histograms clipped to clip factor × tile pixels / 256 with a minimum of one. Redistribute excess across bins, use cumulative histograms and interpolate adjacent tile maps | Useful for uneven local contrast. Tiles and clip factor affect noise amplification. This implementation can differ numerically from OpenCV CLAHE. |
| Sharpen | Rounded, clipped unsharp mask I + amount × (I − Gaussian(I)) | Highlights edges and can create halos. Original-channel intensity measurements bypass this transform. |
| Image quality | Interior four-neighbor Laplacian mean square in DN²; lower median absolute Laplacian divided by 0.67449√20; fraction at 0 or 255 | The noise proxy assumes locally flat content with independent Gaussian noise. Structure and focus affect it. Compare focus only under comparable optics and image content. |
| Manual and Otsu | Manual integer DN boundary, or histogram split maximizing weighted between-class variance. First maximizer wins. Bright uses I > T and dark uses I ≤ T. Uniform Otsu images produce an empty mask | Useful when foreground and background separate globally. Large class imbalance or gradients can make thresholds unreliable. |
| Adaptive mean | Bright when I > local mean + offset; dark when I < local mean − offset. The radius defines a clipped square neighborhood | Useful with uneven backgrounds. Compare the intermediate mask for halos and fragmented objects. |
| Binary operations | Erosion and dilation use all points of a square element with zero exterior. Opening erodes then dilates. Closing dilates then erodes. Gradient is dilation minus erosion | Radius changes topology and apparent object widths. Frame edges are treated as exterior. |
| Hole fill | Flood background from the frame edge with the complementary topology (4 or 8 neighbors) | Fills enclosed background. Leave disabled for biological holes or lumen measurements. |
| Labeling and filtering | Connected foreground under 4 or 8 adjacency, scanned in raster order. Retain configured inclusive area range and optionally exclude candidates touching any frame edge | IDs are unique within a run. Filtering changes IDs. Counts describe candidate regions. |
| Distance-marker watershed | Exact city-block distance to background including the exterior. Label thresholded cores relative to each connected foreground maximum. Flood the inverted distance surface with a FIFO plateau queue and stable raster-order marker initialization | Can split touching compact structures. Long objects and weak necks can under- or over-separate. Plateau ties go to the first arriving front; inspect markers and labels. |
| Outline | Foreground pixels with a different 4-neighbor label or a frame contact | A one-pixel raster outline. Vector contours and perimeter metrics are outside this workflow. |
| Band and summary | Dilated union mask − eroded union mask. Area equals foreground pixel count, integrated DN is the sum, mean is the sum divided by the count when positive | A geometric region that may contain adjacent image structures. Use the original channel to interpret intensity. |

All filter and morphology radius values use raster pixels. When calibrated axis spacing differs, a square pixel structuring element has unequal physical extents. The report stores both calibrations without changing that neighborhood.
