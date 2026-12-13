"""Compare Peer synthetic fixtures with explicitly equivalent scikit-image settings."""
import json
import subprocess
from pathlib import Path

import numpy as np
from skimage.filters import threshold_otsu
from skimage.measure import label, regionprops
from skimage.morphology import opening

root = Path(__file__).resolve().parents[1]
program = """
import {otsu, threshold, morph, components} from './src/science/segmentation.js';
const width=11, height=9, d={width,height};
const gray=Uint8Array.from({length:width*height}, (_,i) => {
 const x=i%width, y=Math.floor(i/width);
 return x>=2&&x<=6&&y>=2&&y<=6 || x===8&&y===2 ? 200 : 20;
});
const p={method:'otsu',polarity:'bright'};
const opened=morph(threshold(gray,d,p).pixels,d,{operation:'open',radius:1});
const labels=components(opened,d,{connectivity:4});
console.log(JSON.stringify({gray:[...gray], opened:[...opened], labels:[...labels.pixels], threshold:otsu(gray)}));
"""
peer = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", program], cwd=root))
gray = np.array(peer["gray"], dtype=np.uint8).reshape(9, 11)
cutoff = threshold_otsu(gray)
opened = opening(gray > cutoff, footprint=np.ones((3, 3), dtype=bool), mode="min")
labels = label(opened, connectivity=1)
np.testing.assert_array_equal(opened.ravel(), peer["opened"])
np.testing.assert_array_equal(labels.ravel(), peer["labels"])
assert cutoff == peer["threshold"]
assert [obj.area for obj in regionprops(labels)] == [25]
print(json.dumps({"fixture": "interior square and isolated pixel", "threshold": int(cutoff),
                  "area_px2": [25], "matching": ["Otsu", "3x3 opening", "4-connectivity labels"]}))
