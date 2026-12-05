import catalog from "../assets/prepared-specimens.json" with { type: "json" };
import { calibration, distance } from "./core.js";

export const preparedSpecimens = catalog.specimens;

export function preparedSpecimen(id) {
  return preparedSpecimens.find((specimen) => specimen.id === id);
}

export function preparedImageSource(specimen) {
  const { author, title, url, license, licenseUrl, changes } = specimen.source;
  return `${title} — ${author} · ${license} (${licenseUrl}) · ${url} · ${changes}`;
}

export function preparedCalibration(specimen) {
  if (!specimen?.scaleBar) return null;
  const { start, end, lengthUm } = specimen.scaleBar;
  const lengthPx = distance(start, end);
  const scale = calibration(lengthPx, lengthUm);
  const calibrationId = `${specimen.id}-source-scale-v${catalog.version}`;
  return {
    scale,
    calibrationId,
    reference: {
      method: "reference_line",
      image_id: specimen.id,
      calibration_id: calibrationId,
      x1_px: start[0],
      y1_px: start[1],
      x2_px: end[0],
      y2_px: end[1],
      known_length_um: lengthUm,
      reference_distance_px: lengthPx,
      um_per_px: scale,
      source: `Source scale bar · ${specimen.source.url}`,
    },
  };
}

export function hasPreparedCalibration(specimen, scale, reference) {
  const expected = preparedCalibration(specimen);
  return Boolean(
    expected &&
      scale === expected.scale &&
      Object.entries(expected.reference).every(
        ([key, value]) => reference?.[key] === value,
      ),
  );
}

// Choose a 1, 2, or 5 × power-of-ten physical length that fits the target width.
export function displayScaleBar(umPerPixel, zoom, maxWidth = 100) {
  const maximum = (maxWidth * umPerPixel) / zoom;
  if (!Number.isFinite(maximum) || maximum <= 0) return null;
  const decade = 10 ** Math.floor(Math.log10(maximum));
  const lengthUm = [5, 2, 1]
    .map((step) => step * decade)
    .find((length) => length <= maximum);
  if (!lengthUm) return null;
  const units = lengthUm >= 1000 ? "mm" : lengthUm < 1 ? "nm" : "µm";
  const value =
    units === "mm"
      ? lengthUm / 1000
      : units === "nm"
        ? lengthUm * 1000
        : lengthUm;
  return {
    width: (lengthUm / umPerPixel) * zoom,
    label: `${Number(value.toPrecision(3))} ${units}`,
  };
}
