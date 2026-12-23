import hashlib, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1] / "Tools"))
from validate_assets import REQUIRED, validate

class ManifestTest(unittest.TestCase):
    def test_gate(self):
        with tempfile.TemporaryDirectory() as d:
            Path(d, "m.obj").write_bytes(b"v 0 0 0\n")
            a = dict.fromkeys(REQUIRED, "test")
            a.update(file="m.obj", license="CC-BY-4.0", status="source_identifiee",
                     sha256=hashlib.sha256(b"v 0 0 0\n").hexdigest())
            self.assertEqual(validate([a], d), [])
            for bad in ({"license": "inconnue"}, {"sha256": "0"}, {"file": "../x"}, {"source": ""}):
                self.assertTrue(validate([{**a, **bad}], d), bad)

unittest.main()
