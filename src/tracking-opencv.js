import { trackingParameters } from "./tracking.js";
let loading;
export function loadOpenCV() {
  // Import our ESM wrapper: a CJS namespace exposing legacy cv.then can itself
  // be assimilated by a bundler's dynamic-import Promise bridge.
  if (!loading)
    loading = import("./opencv-runtime.js").then((module) =>
      module.initialize(),
    );
  return loading;
}
// Uses OpenCV APIs, not a copied upstream segmentation algorithm. Inputs unchanged.
export function detectContours(
  cv,
  image,
  originalWidth,
  originalHeight,
  parameters,
  diagnostics = null,
) {
  const p = trackingParameters(parameters),
    owned = [];
  const own = (mat) => {
    owned.push(mat);
    return mat;
  };
  try {
    const src = own(cv.matFromImageData(image)),
      gray = own(new cv.Mat()),
      adjusted = own(new cv.Mat()),
      mask = own(new cv.Mat()),
      contours = own(new cv.MatVector()),
      hierarchy = own(new cv.Mat());
    if (p.channel === "gray") cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    else {
      // The pinned OpenCV.js build exposes split(), not extractChannel().
      const planes = own(new cv.MatVector());
      cv.split(src, planes);
      const plane = own(
        planes.get(["red", "green", "blue"].indexOf(p.channel)),
      );
      plane.copyTo(gray);
    }
    gray.convertTo(adjusted, cv.CV_8U, p.contrast, p.brightness);
    if (p.thresholdMode === "adaptive")
      cv.adaptiveThreshold(
        adjusted,
        mask,
        255,
        cv.ADAPTIVE_THRESH_GAUSSIAN_C,
        p.darkObjects ? cv.THRESH_BINARY_INV : cv.THRESH_BINARY,
        35,
        3,
      );
    else
      cv.threshold(
        adjusted,
        mask,
        p.threshold,
        255,
        (p.darkObjects ? cv.THRESH_BINARY_INV : cv.THRESH_BINARY) |
          (p.thresholdMode === "otsu" ? cv.THRESH_OTSU : 0),
      );
    for (const [radius, mode] of [
      [p.openRadius, cv.MORPH_OPEN],
      [p.closeRadius, cv.MORPH_CLOSE],
    ])
      if (radius) {
        const kernel = own(
          cv.getStructuringElement(
            cv.MORPH_ELLIPSE,
            new cv.Size(2 * radius + 1, 2 * radius + 1),
          ),
        );
        cv.morphologyEx(mask, mask, mode, kernel);
      }
    cv.findContours(
      mask,
      contours,
      hierarchy,
      cv.RETR_EXTERNAL,
      cv.CHAIN_APPROX_SIMPLE,
    );
    const sx = originalWidth / image.width,
      sy = originalHeight / image.height,
      objects = [];
    if (diagnostics) {
      diagnostics.raw_contours = contours.size();
      diagnostics.rejected_area = 0;
      diagnostics.rejected_border = 0;
      diagnostics.width = image.width;
      diagnostics.height = image.height;
      diagnostics.preprocessed = new Uint8Array(adjusted.data);
      diagnostics.thresholded = new Uint8Array(mask.data);
      diagnostics.gray_min = cv.minMaxLoc(gray).minVal;
      diagnostics.gray_max = cv.minMaxLoc(gray).maxVal;
    }
    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i);
      try {
        if (
          p.excludeBorder &&
          Array.from({ length: contour.rows }, (_, j) => [
            contour.data32S[j * 2],
            contour.data32S[j * 2 + 1],
          ]).some(
            ([x, y]) =>
              x <= 0 || y <= 0 || x >= image.width - 1 || y >= image.height - 1,
          )
        ) {
          if (diagnostics) diagnostics.rejected_border++;
          continue;
        }
        const area = cv.contourArea(contour) * sx * sy;
        if (area < p.minArea || area > p.maxArea) {
          if (diagnostics) diagnostics.rejected_area++;
          continue;
        }
        const m = cv.moments(contour);
        if (!m.m00) continue;
        const boundary = [];
        // Display simplification only; area and centroid use the complete contour.
        const stride = Math.max(1, Math.ceil(contour.rows / 512));
        for (let j = 0; j < contour.rows; j += stride)
          boundary.push([
            contour.data32S[j * 2] * sx,
            contour.data32S[j * 2 + 1] * sy,
          ]);
        objects.push({
          x: (m.m10 / m.m00) * sx,
          y: (m.m01 / m.m00) * sy,
          area,
          boundary,
        });
        if (objects.length > 100)
          throw new Error(
            "More than 100 candidate objects. Adjust threshold or area limits.",
          );
      } finally {
        contour.delete();
      }
    }
    return objects;
  } finally {
    for (const item of owned.reverse()) item.delete();
  }
}
