import os, tempfile, unittest
from inventory import load_csv
class T(unittest.TestCase):
    def test_load(self):
        p=os.path.join(tempfile.mkdtemp(),'s.csv')
        open(p,'w').write('bolt,2,0.5\nnut,4,0.25\n')
        self.assertEqual(load_csv(p).total_value(),2.0)
