import unittest
from inventory import Inventory


class InventoryTest(unittest.TestCase):
    def test_add_and_total(self):
        inv = Inventory()
        inv.add("bolt", 10, 0.5)
        self.assertEqual(inv.total_value(), 5.0)


if __name__ == "__main__":
    unittest.main()
