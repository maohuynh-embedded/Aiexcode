import unittest
from inventory import Inventory
class T(unittest.TestCase):
    def test_remove(self):
        i=Inventory(); i.add('a',2,1.0); i.remove('a',1); self.assertEqual(i.items['a']['qty'],1)
        with self.assertRaises(ValueError): i.remove('a',5)
        self.assertEqual(i.items['a']['qty'],1)
        with self.assertRaises(ValueError): i.remove('zzz',1)
