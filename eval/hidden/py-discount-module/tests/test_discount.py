import unittest
from discount import apply_discount
class T(unittest.TestCase):
    def test_d(self):
        self.assertEqual(apply_discount(10,25),7.5)
        self.assertEqual(apply_discount(9.99,10),8.99)
        for bad in (-1,101): 
            with self.assertRaises(ValueError): apply_discount(1,bad)
