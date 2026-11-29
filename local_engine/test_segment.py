import unittest
import numpy as np
from segment import segment, png_url, parameters, decode_png
from evaluate import compare_sparse_labels


def picture():
    a=np.zeros((100,140,3),np.uint8)
    yy,xx=np.indices(a.shape[:2])
    a[((xx-50)**2+(yy-50)**2<25**2)|((xx-82)**2+(yy-50)**2<25**2)]=230
    return a


class SegmentationTests(unittest.TestCase):
    def test_sparse_reference_is_matched_one_to_one_without_full_precision(self):
        truth=np.zeros((20,20),np.uint16);truth[2:6,2:6]=1
        pred=truth.copy();pred[12:18,12:18]=2
        result=compare_sparse_labels(pred,truth)
        self.assertEqual(len(result),1);self.assertEqual(result.iou.iloc[0],1)
        self.assertNotIn('precision',result.columns)

    def test_missing_reference_match_and_grid_validation(self):
        truth=np.zeros((20,20),np.uint16);truth[2:6,2:6]=1
        self.assertEqual(compare_sparse_labels(np.zeros_like(truth),truth).iou.iloc[0],0)
        with self.assertRaises(ValueError):compare_sparse_labels(truth,np.zeros((4,4)))

    def test_watershed_splits_touching_foreground(self):
        r=segment({'image':png_url(picture()),'parameters':{'preset':'bright','channel':'gray','min_area':50,'seed_distance':12}})
        self.assertEqual(r['foreground_components'],1)
        self.assertEqual(r['count'],2)
        self.assertEqual([c['id'] for c in r['cells']],[1,2])
        self.assertEqual(sum(n for _,n in r['labels_rle']),14000)
        self.assertTrue(all('manual review' in c['review'][0] for c in r['cells']))

    def test_constant_frame_rejected_explicitly(self):
        with self.assertRaisesRegex(ValueError,'variation'):
            segment({'image':png_url(np.zeros((40,40,3),np.uint8))})

    def test_zero_survivors_are_reported(self):
        r=segment({'image':png_url(picture()),'parameters':{'min_area':10000}})
        self.assertEqual(r['count'],0)
        self.assertTrue(any('ZERO' in x for x in r['warnings']))

    def test_source_pixels_not_modified(self):
        a=picture();before=a.copy();url=png_url(a)
        r=segment({'image':url})
        np.testing.assert_array_equal(a,before)
        self.assertEqual(r['width'],140);self.assertEqual(r['height'],100)
        self.assertEqual(len(r['source_sha256']),64)

    def test_area_and_parameter_validation(self):
        for p in [{'sigma':float('inf')},{'min_area':200,'max_area':2},{'unknown':1},{'seed_distance':1.5},{'exclude_border':'yes'}]:
            with self.assertRaises(ValueError):parameters(p)

    def test_unsupported_input_rejected(self):
        for v in ['https://example.com/private.png','data:image/jpeg;base64,AA==','data:image/png;base64,bad']:
            with self.assertRaises(Exception):decode_png(v)


if __name__=='__main__':unittest.main()
