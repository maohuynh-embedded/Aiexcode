import unittest
from lineparser import parse_line
class T(unittest.TestCase):
    def test_valid(self):
        self.assertEqual(parse_line('a,1,2'),('a',1,2.0))
    def test_bad(self):
        with self.assertRaises(ValueError): parse_line('a,x,2')
    def test_dec(self):
        self.assertEqual(parse_line('a,1,2.75')[2],2.75)
