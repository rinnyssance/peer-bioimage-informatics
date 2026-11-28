"""Rebuild the endpoint-based demonstration, independently of well profiles."""
from pathlib import Path
import csv
import hashlib
import json
import math
from PIL import Image

ROOT = Path(__file__).resolve().parent


def line_distance(x1, y1, x2, y2, width, height):
    points = [float(v) for v in (x1, y1, x2, y2)]
    if not all(math.isfinite(v) for v in points):
        raise ValueError("Coordinates must be finite")
    a, b, c, d = points
    if not (0 <= a < width and 0 <= c < width and 0 <= b < height and 0 <= d < height):
        raise ValueError("Endpoint outside the original image")
    distance = math.hypot(c - a, d - b)
    if distance == 0:
        raise ValueError("Zero-length selection")
    return distance


def main():
    manifest = json.loads((ROOT / 'collection/image_manifest.json').read_text())
    path = ROOT / manifest['local_file']
    if hashlib.sha256(path.read_bytes()).hexdigest() != manifest['sha256']:
        raise ValueError('Image checksum changed')
    with Image.open(path) as image:
        width, height = image.size
    with (ROOT / 'collection/demo_endpoints.csv').open(newline='', encoding='utf-8') as stream:
        rows = list(csv.DictReader(stream))
    ids = set()
    pairs = {}
    for row in rows:
        key = (row['image_id'], row['cell_id'], row['measurement_type'])
        if key in ids:
            raise ValueError(f'Duplicate observation: {key}')
        ids.add(key)
        if row['measurement_type'] not in ('LENGTH', 'WIDTH'):
            raise ValueError('Unknown measurement type')
        if row['image_id'] != manifest['image_id']:
            raise ValueError('Image identity mismatch')
        row['distance_px'] = line_distance(*(row[k] for k in ('x1_px', 'y1_px', 'x2_px', 'y2_px')), width, height)
        row.update(um_per_px='', distance_um='', calibration_id='')
        pairs.setdefault(row['cell_id'], {})[row['measurement_type']] = row['distance_px']
    out = ROOT / 'collection/results'
    out.mkdir(exist_ok=True)
    with (out / 'demo_measurements.csv').open('w', newline='', encoding='utf-8') as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    with (out / 'demo_nucleus_pairs.csv').open('w', newline='', encoding='utf-8') as stream:
        writer = csv.DictWriter(stream, fieldnames=['cell_id', 'length_px', 'width_px', 'aspect_ratio'])
        writer.writeheader()
        for cell, pair in pairs.items():
            if set(pair) != {'LENGTH', 'WIDTH'}:
                raise ValueError(f'Missing paired measurement for {cell}')
            writer.writerow(dict(cell_id=cell, length_px=pair['LENGTH'], width_px=pair['WIDTH'],
                                 aspect_ratio=pair['LENGTH'] / pair['WIDTH']))
    print(f'Image hash verified; exported {len(rows)} lines and {len(pairs)} paired nuclei, in pixels.')


if __name__ == '__main__':
    main()
