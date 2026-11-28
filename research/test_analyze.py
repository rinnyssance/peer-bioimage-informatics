import unittest
import pandas as pd
from analyze import FEATURES, KEYS, prepare


def example():
    return pd.DataFrame({KEYS[0]: ["p", "p"], KEYS[1]: ["B02", "A01"],
                         **{f: [2.0, 3.0] for f in FEATURES}})


class ImportTests(unittest.TestCase):
    def test_subset_is_deterministic_and_source_is_unchanged(self):
        source = example()
        before = source.copy(deep=True)
        self.assertEqual(prepare(source, 1).iloc[0][KEYS[1]], "A01")
        pd.testing.assert_frame_equal(source, before)

    def test_duplicate_wells_are_rejected(self):
        source = example()
        source[KEYS[1]] = "A01"
        with self.assertRaises(ValueError):
            prepare(source)

    def test_missing_columns_are_rejected(self):
        with self.assertRaises(ValueError):
            prepare(example().drop(columns=[KEYS[0]]))

    def test_bad_values_are_flagged_and_not_imputed(self):
        source = example().astype({next(iter(FEATURES)): object})
        source.loc[0, next(iter(FEATURES))] = "bad"
        source.loc[1, "Nuclei_AreaShape_MinorAxisLength"] = 0
        result = prepare(source)
        self.assertTrue(result["peer_exclusion_reason"].ne("").all())
        self.assertTrue(pd.isna(result.loc[0, next(iter(FEATURES))]))

    def test_nonfinite_values_and_inconsistent_axes_are_flagged(self):
        source = example()
        source.loc[0, "Cells_AreaShape_Area"] = float("inf")
        source.loc[1, "Nuclei_AreaShape_MinorAxisLength"] = 9
        self.assertTrue(prepare(source)["peer_exclusion_reason"].ne("").all())


if __name__ == "__main__":
    unittest.main()
