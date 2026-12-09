import unittest
from presets import lookup_baud, PRESETS
class T(unittest.TestCase):
    def test_l(self):
        self.assertEqual(lookup_baud('PRESET_001'),19200)
        self.assertEqual(lookup_baud('preset_000'),9600)
        self.assertIsNone(lookup_baud('nope'))
        self.assertEqual(len(PRESETS),120)
