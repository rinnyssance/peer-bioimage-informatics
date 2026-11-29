import { observationOrigin } from "./core.js";

export const originLabel = (row) =>
  ({
    AI_PREPARED_EXAMPLE: "AI-prepared example",
    USER_OBSERVATION: "User-reported",
    IMPORTED_UNVERIFIED: "Imported · unverified",
  })[observationOrigin(row)];
export const objectKey = (row) =>
  JSON.stringify([row.sample_id, row.image_id, row.cell_id]);
export function calibrationReference(row) {
  if (!row.calibration_reference) return null;
  try {
    return typeof row.calibration_reference === "string"
      ? JSON.parse(row.calibration_reference)
      : row.calibration_reference;
  } catch {
    return null;
  }
}

const SORT_FIELDS = new Set([
  "measurement_id",
  "sample_id",
  "image_id",
  "cell_id",
  "measurement_type",
  "distance_px",
  "distance_um",
  "observed_at",
  "observer",
]);
const NUMERIC_FIELDS = new Set(["distance_px", "distance_um"]);
const collator = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});
export function observationView(
  rows,
  {
    query = "",
    origin = "",
    type = "",
    sortBy = "observed_at",
    direction = "desc",
  } = {},
) {
  if (!SORT_FIELDS.has(sortBy) || !["asc", "desc"].includes(direction))
    throw new Error("Unsupported observation sort.");
  const term = query.trim().toLocaleLowerCase();
  return rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => {
      if (origin && observationOrigin(row) !== origin) return false;
      if (type && row.measurement_type !== type) return false;
      const reference = calibrationReference(row);
      return (
        !term ||
        [
          row.measurement_id,
          row.sample_id,
          row.image_id,
          row.cell_id,
          row.measurement_type,
          row.observer,
          row.source,
          row.notes,
          row.calibration_id,
          reference?.source,
          originLabel(row),
        ].some((value) =>
          String(value ?? "")
            .toLocaleLowerCase()
            .includes(term),
        )
      );
    })
    .sort((a, b) => {
      let left = a.row[sortBy],
        right = b.row[sortBy];
      const missingLeft = left === null || left === undefined || left === "";
      const missingRight =
        right === null || right === undefined || right === "";
      // Unknown physical values remain last in either direction; they are not zero.
      if (missingLeft !== missingRight) return missingLeft ? 1 : -1;
      let order = 0;
      if (!missingLeft) {
        if (sortBy === "observed_at")
          order = Date.parse(left) - Date.parse(right);
        else if (NUMERIC_FIELDS.has(sortBy)) order = left - right;
        else order = collator.compare(String(left), String(right));
      }
      return (direction === "asc" ? order : -order) || a.index - b.index;
    })
    .map(({ row }) => row);
}

export function publishedView(rows, query = "") {
  const term = query.trim().toLocaleLowerCase();
  return rows.filter((row) =>
    `${row.Image_Metadata_Plate} ${row.Image_Metadata_Well}`
      .toLocaleLowerCase()
      .includes(term),
  );
}

export function linesForPairs(rows, pairs) {
  const keys = new Set(pairs.map(objectKey));
  return rows.filter((row) => keys.has(objectKey(row)));
}
