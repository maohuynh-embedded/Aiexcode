import unittest
from lineparser import parse_line
class T(unittest.TestCase):
    def test_parse(self):
        self.assertEqual(parse_line(' bolt , 3 , 0.5 \n'),('bolt',3,0.5))
        self.assertIsNone(parse_line(''))
        self.assertIsNone(parse_line('   \n'))
        self.assertIsNone(parse_line('# header'))
        with self.assertRaises(ValueError): parse_line('bolt,x,1')
