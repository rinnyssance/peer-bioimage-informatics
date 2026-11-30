"""Peer adapter to scikit-image marker-controlled watershed; no learned model."""
import base64
import hashlib
import io
import time
from importlib.metadata import version

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage import color, exposure, filters, measure, morphology, segmentation

ENGINE_VERSION = "peer-watershed-live-2026-11-29.2"
MAX_PIXELS = 4_000_000


def png_url(array):
    out = io.BytesIO()
    Image.fromarray(array).save(out, format="PNG")
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode("ascii")


def decode_png(value):
    if not isinstance(value, str) or not value.startswith("data:image/png;base64,"):
        raise ValueError("A PNG data URL is required")
    raw = base64.b64decode(value.split(",", 1)[1], validate=True)
    if len(raw) > 12_000_000:
        raise ValueError("Encoded image exceeds 12 MB")
    with Image.open(io.BytesIO(raw)) as image:
        if image.format != "PNG" or image.width * image.height > MAX_PIXELS or max(image.size) > 4096:
            raise ValueError("PNG must be at most 4 MP and 4096 pixels per side; no silent resizing")
        if getattr(image, "n_frames", 1) != 1:
            raise ValueError("Use a single still frame")
        rgb = np.asarray(image.convert("RGB")).copy()
    return rgb, raw


def parameters(values):
    defaults = dict(preset="interiors", channel="red", sigma=0.8, gamma=1, threshold=-1,
                    min_area=40, max_area=10000, seed_distance=8, close_radius=0,
                    exclude_border=True, threshold_mode="legacy", adaptive_block=35,
                    open_radius=0, roi=None)
    if set(values) - set(defaults):
        raise ValueError("Unknown processing parameter")
    p = defaults | values
    if p["preset"] not in ["interiors", "bright", "dark"] or p["channel"] not in ["gray", "red", "green", "blue"]:
        raise ValueError("Unknown preset or channel")
    if p['threshold_mode'] not in ['legacy', 'fixed', 'otsu', 'adaptive']:
        raise ValueError('Unknown threshold mode')
    for key, low, high in [("sigma", 0, 5), ("gamma", .1, 3), ("threshold", -1, 1), ("min_area", 1, MAX_PIXELS),
                           ("max_area", 1, MAX_PIXELS), ("seed_distance", 1, 100), ("close_radius", 0, 5),
                           ('open_radius', 0, 5), ('adaptive_block', 3, 101)]:
        p[key] = float(p[key])
        if not np.isfinite(p[key]) or not low <= p[key] <= high:
            raise ValueError(f"Invalid {key}")
    for key in ["min_area", "max_area", "seed_distance", "close_radius", 'open_radius', 'adaptive_block']:
        if not p[key].is_integer():
            raise ValueError(f"{key} must be an integer")
        p[key] = int(p[key])
    if p['adaptive_block'] % 2 != 1:
        raise ValueError('Adaptive block must be odd')
    if p['roi'] is not None:
        roi = p['roi']
        if (not isinstance(roi, list) or len(roi) != 4 or
                any(not isinstance(v, (int, float)) or not np.isfinite(v) for v in roi) or
                not (0 <= roi[0] < roi[2] <= 1 and 0 <= roi[1] < roi[3] <= 1)):
            raise ValueError('ROI must be normalized [left, top, right, bottom]')
    if p["min_area"] > p["max_area"] or type(p["exclude_border"]) is not bool:
        raise ValueError("Invalid area range or border flag")
    return p


def rle(labels):
    flat = labels.ravel()
    starts = np.r_[0, np.flatnonzero(flat[1:] != flat[:-1]) + 1]
    counts = np.diff(np.r_[starts, flat.size])
    return np.column_stack((flat[starts], counts)).astype(int).tolist()


def segment(payload):
    start = time.perf_counter()
    live = payload.get('live') is True
    diagnostics = not live or payload.get('diagnostics') is True
    rgb, raw = decode_png(payload.get("image"))
    p = parameters(payload.get("parameters", {}))
    if p["channel"] == "gray":
        gray = color.rgb2gray(rgb)
    else:
        gray = rgb[:, :, ["red", "green", "blue"].index(p["channel"])].astype(float) / 255
    low, high = np.percentile(gray, (1, 99))
    if high - low < 1e-6:
        raise ValueError("No usable intensity variation. Inspect the original, lighting and selected channel.")
    normalized = exposure.rescale_intensity(gray, in_range=(low, high), out_range=(0, 1))
    processed = filters.gaussian(normalized, sigma=p["sigma"], preserve_range=True)
    processed = exposure.adjust_gamma(np.clip(processed, 0, 1), gamma=p["gamma"])
    threshold = float(filters.threshold_otsu(processed)) if p['threshold_mode'] == 'otsu' or (p['threshold_mode'] == 'legacy' and p["threshold"] == -1) else max(0, p["threshold"])
    if p['threshold_mode'] == 'adaptive':
        threshold = filters.threshold_local(processed, p['adaptive_block'], method='gaussian')
    foreground = processed < threshold if p["preset"] == "dark" else processed > threshold
    if p["preset"] == "bright":
        # Nucleoli are holes in fluorescent intensity, not separate background
        # compartments. This assumption is confined to the compact/nuclear preset.
        foreground = ndi.binary_fill_holes(foreground)
    if p["close_radius"]:
        foreground = morphology.binary_closing(foreground, morphology.disk(p["close_radius"]))
    if p['open_radius']:
        foreground = morphology.opening(foreground, morphology.disk(p['open_radius']), mode="ignore")
    if p['roi'] is not None:
        left, top, right, bottom = p['roi']
        allowed = np.zeros(foreground.shape, bool)
        y0, y1 = int(top * rgb.shape[0]), int(bottom * rgb.shape[0])
        x0, x1 = int(left * rgb.shape[1]), int(right * rgb.shape[1])
        allowed[y0:y1, x0:x1] = True
        foreground &= allowed
        if p['exclude_border']:
            inner = ndi.binary_erosion(allowed)
            foreground = segmentation.clear_border(foreground, mask=inner)
    foreground = morphology.remove_small_objects(foreground, max_size=p["min_area"] - 1)
    if p["exclude_border"]:
        foreground = segmentation.clear_border(foreground)
    distance = ndi.distance_transform_edt(foreground)
    # A stained-wall preset seeds each enclosed light chamber once. Compact
    # objects use separated distance maxima to propose splits in touching blobs.
    components, component_count = ndi.label(foreground)
    markers = np.zeros(foreground.shape, np.int32)
    if p["preset"] == "interiors":
        for index, slices in enumerate(ndi.find_objects(components), 1):
            if slices is None:
                continue
            local = np.where(components[slices] == index, distance[slices], -1)
            y, x = np.unravel_index(np.argmax(local), local.shape)
            markers[y + slices[0].start, x + slices[1].start] = index
    else:
        maxima = (distance == ndi.maximum_filter(distance, size=2 * p["seed_distance"] + 1)) & foreground
        markers, _ = ndi.label(maxima)
    if markers.max() > 2000:
        raise ValueError("More than 2000 seeds. Increase minimum area or seed distance.")
    elevation = filters.sobel(processed) if p["preset"] == "interiors" else -distance
    labels = segmentation.watershed(elevation, markers, mask=foreground, watershed_line=True)
    filtered = np.zeros_like(labels, dtype=np.uint16)
    next_id = 1
    for region in measure.regionprops(labels):
        if p["min_area"] <= region.area <= p["max_area"]:
            local = filtered[region.slice]
            local[region.image] = next_id
            next_id += 1
    labels = filtered
    cells = []
    for region in measure.regionprops(labels):
        y, x = region.centroid
        y0, x0, y1, x1 = region.bbox
        warnings = ["Unvalidated candidate; manual review required"]
        if min(y0, x0) == 0 or y1 == rgb.shape[0] or x1 == rgb.shape[1]:
            warnings.append("Touches image border")
        if not live and region.solidity < .8:
            warnings.append("Irregular/concave region: possible merge or artifact")
        perimeter = float(region.perimeter_crofton)
        minor = float(region.axis_minor_length)
        cells.append(dict(id=int(region.label), x_px=float(x), y_px=float(y), area_px2=int(region.area),
                          perimeter_px=perimeter, perimeter_method='Crofton 4-direction pixel estimate',
                          circularity=float(4 * np.pi * region.area / perimeter**2) if perimeter else None,
                          aspect_ratio=float(region.axis_major_length / minor) if minor else None,
                          bbox=[int(x0), int(y0), int(x1), int(y1)], review=warnings))
    images = {}
    if diagnostics:
        boundaries = segmentation.find_boundaries(labels, mode="inner")
        overlay = np.zeros((*labels.shape, 4), dtype=np.uint8)
        overlay[boundaries] = [125, 255, 190, 255]
        colored = color.label2rgb(labels, bg_label=0, bg_color=(0, 0, 0))
        images = dict(preprocessed=png_url(np.uint8(np.clip(processed, 0, 1) * 255)),
                      threshold=png_url(np.uint8(foreground) * 255), boundaries=png_url(overlay),
                      masks=png_url(np.uint8(colored * 255)))
    warnings = ["Experimental instance proposals, not validated cell identities or membrane measurements."]
    if not cells:
        warnings.append("ZERO instances survived filtering: inspect foreground, threshold, size range and polarity.")
    fraction = float(foreground.mean())
    if fraction < .005 or fraction > .85:
        warnings.append("Very low/high foreground fraction; likely unsuitable threshold or background separation.")
    return dict(engine=ENGINE_VERSION, library_versions={n: version(n) for n in ["scikit-image", "numpy", "scipy", "pandas", "Pillow"]},
                width=rgb.shape[1], height=rgb.shape[0], source_sha256=hashlib.sha256(raw).hexdigest(),
                parameters=p, effective_threshold=float(np.mean(threshold)), foreground_fraction=fraction,
                foreground_components=int(component_count), seeds=int(markers.max()), count=len(cells),
                cells=cells, labels_rle=rle(labels), label_mask_png=png_url(labels) if not live else None,
                images=images, output_profile='live-compact' if live else 'still-full', warnings=warnings,
                target="candidate cell interiors/compartments" if p["preset"] == "interiors" else "candidate foreground objects/nuclei",
                elapsed_processing_s=time.perf_counter() - start)
