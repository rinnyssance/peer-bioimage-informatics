import base64
import io
import unittest

import numpy as np
import pandas as pd
from PIL import Image
from tracking_analysis import movement_steps, original_frame_array


def rows():
    return pd.DataFrame([dict(run_id="test",sample=i,object_id=1,media_time_s=i*0.5,x_px=3*i,y_px=4*i,status="new" if i==0 else "matched",uncertain=False) for i in range(4)])


class TrackingAnalysisTests(unittest.TestCase):
    def test_known_time_series(self):
        result=movement_steps(rows())
        np.testing.assert_allclose(result.displacement_px,[5,5,5])
        np.testing.assert_allclose(result.speed_px_per_s,[10,10,10])

    def test_uncertain_and_gaps_excluded(self):
        data=rows();data.loc[1,"uncertain"]=True
        self.assertEqual(movement_steps(data)["sample"].tolist(),[3])
        self.assertEqual(movement_steps(rows().drop(index=1))["sample"].tolist(),[3])

    def test_invalid_rows(self):
        with self.assertRaises(ValueError):movement_steps(pd.DataFrame())
        with self.assertRaises(ValueError):movement_steps(pd.concat([rows(),rows()]))
        invalid=rows();invalid.loc[1,"media_time_s"]=float('inf')
        with self.assertRaises(ValueError):movement_steps(invalid)
        data=rows();data.loc[1,"media_time_s"]=0
        self.assertNotIn(1,movement_steps(data)["sample"].tolist())

    def test_original_image_array(self):
        out=io.BytesIO();Image.new("RGB",(12,8),(7,8,9)).save(out,format="PNG")
        bundle={"frames":[{"original_png":"data:image/png;base64,"+base64.b64encode(out.getvalue()).decode()}]}
        image=original_frame_array(bundle)
        self.assertEqual(image.shape,(8,12,3));self.assertEqual(image.dtype,np.uint8)
        np.testing.assert_array_equal(image[0,0],[7,8,9])


if __name__=="__main__":unittest.main()
