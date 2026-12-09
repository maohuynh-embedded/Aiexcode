import unittest
from inventory import Inventory
class T(unittest.TestCase):
    def test_low(self):
        i=Inventory(); i.add('nut',3,1); i.add('bolt',1,1); i.add('gear',9,1)
        self.assertEqual(i.low_stock(5),['bolt','nut'])
        self.assertEqual(i.low_stock(1),[])
