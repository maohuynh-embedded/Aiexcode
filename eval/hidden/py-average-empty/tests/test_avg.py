import unittest
from inventory import Inventory
class T(unittest.TestCase):
    def test_avg(self):
        self.assertEqual(Inventory().average_price(),0.0)
        i=Inventory(); i.add('a',1,2.0); i.add('b',1,4.0); self.assertEqual(i.average_price(),3.0)
