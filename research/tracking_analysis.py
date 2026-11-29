"""Peer-authored learning utilities. No model fitting or biological validation.

Usage: python research/tracking_analysis.py observations.csv --output steps.csv
       python research/tracking_analysis.py bundle.json --output steps.csv
"""
import argparse
import base64
import io
import json
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image


def original_frame_array(bundle, index=0):
    """Inspect an original sampled PNG as an H × W × 3 NumPy array."""
    encoded = bundle["frames"][index]["original_png"]
    if not encoded.startswith("data:image/png;base64,"):
        raise ValueError("Expected a retained original PNG")
    raw = base64.b64decode(encoded.split(",", 1)[1], validate=True)
    with Image.open(io.BytesIO(raw)) as image:
        return np.asarray(image.convert("RGB")).copy()


def movement_steps(frame):
    """Compute sampled displacement only for adjacent, unambiguous matches.

    Speeds describe image-plane motion between sampled media times, not validated
    motility. Camera/stage movement is not separated from specimen movement.
    """
    required = {"run_id", "sample", "object_id", "media_time_s", "x_px", "y_px", "status", "uncertain"}
    if not required.issubset(frame.columns):
        raise ValueError("Missing required tracking columns")
    if frame.duplicated(["run_id", "sample", "object_id"]).any():
        raise ValueError("Duplicate object sample")
    data = frame.copy()
    for column in ["sample", "media_time_s", "x_px", "y_px"]:
        data[column] = pd.to_numeric(data[column], errors="raise")
        nonmissing = data[column].dropna()
        if not np.isfinite(nonmissing).all():
            raise ValueError("Non-finite coordinates or times")
    if data[["sample", "media_time_s"]].isna().any().any():
        raise ValueError("Missing sample index or media time")
    uncertain = data["uncertain"].astype(str).str.lower()
    if not uncertain.isin(["true", "false"]).all():
        raise ValueError("Uncertainty must be true or false")
    data["uncertain"] = uncertain.eq("true")
    data = data.sort_values(["run_id", "object_id", "sample"])
    group = data.groupby(["run_id", "object_id"], sort=False)
    dt = group["media_time_s"].diff()
    distance = np.hypot(group["x_px"].diff(), group["y_px"].diff())
    valid = (data["status"].eq("matched") & ~data["uncertain"]
             & group["uncertain"].shift().eq(False)
             & group["sample"].diff().eq(1) & dt.gt(0)
             & np.isfinite(distance))
    result = data.loc[valid, ["run_id", "sample", "object_id", "media_time_s"]].copy()
    result["dt_s"] = dt[valid]
    result["displacement_px"] = distance[valid]
    result["speed_px_per_s"] = distance[valid] / dt[valid]
    return result.reset_index(drop=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.input.suffix.lower() == ".json":
        bundle = json.loads(args.input.read_text(encoding="utf-8"))
        data = pd.DataFrame(bundle["rows"])
        if bundle["frames"]:
            pixels = original_frame_array(bundle)
            print(f"Original RGB array: shape={pixels.shape}, dtype={pixels.dtype}; intensity is not fluorescence quantification")
    else:
        data = pd.read_csv(args.input)
    steps = movement_steps(data)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    steps.to_csv(args.output, index=False)
    print(f"Wrote {len(steps)} adjacent unambiguous sampled steps; inspect excluded gaps and identity warnings separately.")


if __name__ == "__main__":
    main()
