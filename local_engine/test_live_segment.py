import unittest
import numpy as np
from segment import segment, png_url, parameters

class LiveMorphologyTests(unittest.TestCase):
    def test_compact_live_output_preserves_full_instance_masks_and_measurements(self):
        a=np.zeros((70,90,3),np.uint8);a[20:50,25:65]=220
        payload={'image':png_url(a),'parameters':{'preset':'bright','threshold':.4}}
        full=segment(payload);compact=segment(payload|{'live':True})
        self.assertEqual(full['labels_rle'],compact['labels_rle'])
        self.assertEqual(compact['images'],{})
        self.assertEqual(compact['output_profile'],'live-compact')
        for key in ['area_px2','perimeter_px','circularity','aspect_ratio']:
            self.assertEqual(full['cells'][0][key],compact['cells'][0][key])
        self.assertTrue(segment(payload|{'live':True,'diagnostics':True})['images'])

    def test_enclosed_interiors_and_bright_exterior(self):
        a=np.full((90,140,3),210,np.uint8)
        a[10:80,15:125]=20
        a[20:70,25:65]=190;a[20:70,75:115]=190
        r=segment({'image':png_url(a),'parameters':{'preset':'interiors','threshold_mode':'fixed','threshold':.4,'min_area':40,'max_area':4000}})
        self.assertEqual(r['count'],2)
        for c in r['cells']:
            self.assertGreater(c['perimeter_px'],0);self.assertGreater(c['circularity'],0);self.assertGreater(c['aspect_ratio'],1)
            self.assertTrue(15<c['x_px']<125)

    def test_roi_and_adaptive_parameters_are_bounded(self):
        for p in [{'roi':[.8,0,.2,1]},{'adaptive_block':4},{'open_radius':6},{'threshold_mode':'invented'}]:
            with self.assertRaises(ValueError):parameters(p)
        self.assertEqual(parameters({'threshold_mode':'adaptive'})['adaptive_block'],35)

    def test_otsu_adaptive_and_channels_produce_finite_metadata(self):
        yy,xx=np.indices((80,100));a=np.zeros((80,100,3),np.uint8);a[:,:,0]=np.where((xx-50)**2+(yy-40)**2<400,220,20)
        for mode in ['fixed','otsu','adaptive']:
            r=segment({'image':png_url(a),'parameters':{'channel':'red','threshold_mode':mode,'threshold':.4,'open_radius':1}})
            self.assertTrue(np.isfinite(r['effective_threshold']));self.assertEqual(r['width'],100)

if __name__=='__main__':unittest.main()
