"""Inspect published well averages without changing the upstream data."""
from pathlib import Path
import hashlib
import json
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
KEYS = ["Image_Metadata_Plate", "Image_Metadata_Well"]
FEATURES = {
    "Cells_AreaShape_Area": "pixel^2",
    "Nuclei_AreaShape_Area": "pixel^2",
    "Nuclei_AreaShape_MajorAxisLength": "pixel",
    "Nuclei_AreaShape_MinorAxisLength": "pixel",
}


def prepare(frame, limit=24):
    """Choose the first wells in sorted source order, then flag invalid rows."""
    missing = set(KEYS + list(FEATURES)) - set(frame.columns)
    if missing:
        raise ValueError(f"Missing required columns: {sorted(missing)}")
    if frame[KEYS].isna().any().any():
        raise ValueError("Missing plate or well identifier")
    if frame[KEYS].duplicated().any():
        raise ValueError("Duplicate plate/well identifiers; inspect rather than average")
    if limit < 1:
        raise ValueError("Subset size must be positive")
    subset = frame.sort_values(KEYS, kind="stable").head(limit)[KEYS + list(FEATURES)].copy()
    reasons = pd.Series("", index=subset.index, dtype="string")
    for feature in FEATURES:
        numbers = pd.to_numeric(subset[feature], errors="coerce")
        invalid = numbers.isna() | ~np.isfinite(numbers) | (numbers <= 0)
        reasons.loc[invalid] += feature + ": missing, nonnumeric, nonfinite or nonpositive; "
        subset[feature] = numbers
    invalid_axes = subset["Nuclei_AreaShape_MajorAxisLength"] < subset["Nuclei_AreaShape_MinorAxisLength"]
    reasons.loc[invalid_axes] += "nuclear major axis smaller than minor axis; "
    subset["peer_exclusion_reason"] = reasons.str.rstrip("; ")
    return subset


def main():
    manifest = json.loads((ROOT / "source_manifest.json").read_text(encoding="utf-8"))
    raw = ROOT / manifest["local_file"]
    digest = hashlib.sha256(raw.read_bytes()).hexdigest()
    if digest != manifest["sha256"]:
        raise ValueError("Source checksum changed; inspect the source before analysis")
    frame = pd.read_csv(raw)
    subset = prepare(frame)
    valid = subset.loc[subset["peer_exclusion_reason"].eq("")]
    excluded = subset.loc[~subset["peer_exclusion_reason"].eq("")]
    out = ROOT / "data" / "processed"
    out.mkdir(parents=True, exist_ok=True)
    subset.to_csv(out / "published_well_subset.csv", index=False)
    excluded.to_csv(out / "excluded_wells.csv", index=False)
    summary = []
    for name, unit in FEATURES.items():
        series = valid[name]
        summary.append({"feature": name, "unit": unit,
                        "valid_well_count": len(series),
                        "missing_in_selected_wells": int(subset[name].isna().sum()),
                        "mean_of_well_means": series.mean(),
                        "median_of_well_means": series.median(),
                        "min_well_mean": series.min(), "max_well_mean": series.max()})
    pd.DataFrame(summary).to_csv(out / "descriptive_summary.csv", index=False)
    report = {"source_rows": len(frame), "source_columns": len(frame.columns),
              "selected_wells": len(subset), "valid_wells": len(valid),
              "excluded_wells": len(excluded), "source_sha256_verified": True,
              "selection": "First 24 rows sorted lexicographically by plate and well",
              "row_unit": "experimental well; source values are means across matched cellular objects"}
    (out / "validation.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
