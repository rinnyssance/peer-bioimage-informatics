import unittest
from measure_example import line_distance


class GeometryTests(unittest.TestCase):
    def test_known_triangle_and_reversal(self):
        self.assertEqual(line_distance(0, 0, 3, 4, 512, 512), 5)
        self.assertEqual(line_distance(3, 4, 0, 0, 512, 512), 5)

    def test_fractional_coordinates(self):
        self.assertEqual(line_distance(50, 66.5, 56, 74.5, 512, 512), 10)

    def test_invalid_endpoints(self):
        for points in [(1, 1, 1, 1), (-1, 0, 2, 3), (0, 0, 512, 2), (0, 0, float('nan'), 2)]:
            with self.assertRaises(ValueError):
                line_distance(*points, 512, 512)


if __name__ == '__main__':
    unittest.main()
