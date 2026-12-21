"""Synthetic fixtures only; no licensed potential data is stored in tests."""
import gzip
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "tools" / "build_potcar.py"
spec = importlib.util.spec_from_file_location("build_potcar", SCRIPT)
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


def dataset(element, variant=None):
    return f"VRHFIN ={element}: test\nTITEL = PAW_PBE {variant or element} synthetic\nEnd of Dataset\n".encode()


class PotcarTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.library = self.root / "library"
        self.library.mkdir()
        self.poscar = self.root / "POSCAR"
        self.poscar.write_text("test\n1\n1 0 0\n0 1 0\n0 0 1\nN C N\n1 2 1\nDirect\n0 0 0\n0 0 0\n0 0 0\n0 0 0\n")
        self.output = self.root / "calculation"

    def run_builder(self, *extra):
        return subprocess.run([sys.executable, str(SCRIPT), str(self.poscar),
                               "--potcar-root", str(self.library),
                               "--output-dir", str(self.output), *extra], capture_output=True, text=True)

    def seed(self):
        for element in ("C", "N"):
            (self.library / f"POTCAR.{element}.gz").write_bytes(gzip.compress(dataset(element)))

    def test_order_repeated_blocks_and_counts(self):
        self.seed()
        result = self.run_builder()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.output / "POTCAR").read_bytes(), dataset("N") + dataset("C") + dataset("N"))
        manifest = json.loads((self.output / "POTCAR.manifest.json").read_text())
        self.assertEqual(manifest["species_order"], ["N", "C", "N"])
        self.assertEqual(manifest["atom_counts"], [1, 2, 1])
        self.assertNotEqual(self.run_builder().returncode, 0)

    def test_variant_by_block(self):
        self.seed()
        (self.library / "POTCAR.N_h.gz").write_bytes(gzip.compress(dataset("N", "N_h")))
        result = self.run_builder("--map", "3=N_h")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.output / "POTCAR").read_bytes(), dataset("N") + dataset("C") + dataset("N", "N_h"))

    def test_missing_wrong_element_corrupt_and_ambiguous(self):
        self.seed()
        path = self.library / "POTCAR.N.gz"
        for content in (gzip.compress(dataset("C")), b"not gzip", gzip.compress(dataset("N"))[:12]):
            path.write_bytes(content)
            result = self.run_builder()
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse((self.output / "POTCAR").exists())
        path.unlink()
        self.assertNotEqual(self.run_builder().returncode, 0)
        self.seed()
        (self.library / "N").mkdir()
        (self.library / "N" / "POTCAR").write_bytes(dataset("N"))
        self.assertNotEqual(self.run_builder().returncode, 0)

    def test_folder_formats(self):
        for element in ("C", "N"):
            folder = self.library / element
            folder.mkdir()
            if element == "C":
                (folder / "POTCAR.gz").write_bytes(gzip.compress(dataset(element)))
            else:
                (folder / "POTCAR").write_bytes(dataset(element))
        self.assertEqual(self.run_builder().returncode, 0)

    def test_vasp4_requires_explicit_order(self):
        self.poscar.write_text("test\n1\n1 0 0\n0 1 0\n0 0 1\n2 1\nDirect\n0 0 0\n0 0 0\n0 0 0\n")
        with self.assertRaises(ValueError):
            builder.parse_poscar(self.poscar, None)
        self.assertEqual(builder.parse_poscar(self.poscar, ["C", "H"]), (["C", "H"], [2, 1]))

    def test_cannot_overwrite_source(self):
        self.poscar.write_text("test\n1\n1 0 0\n0 1 0\n0 0 1\nN\n1\nDirect\n0 0 0\n")
        source_dir = self.library / "N"
        source_dir.mkdir()
        source = source_dir / "POTCAR"
        source.write_bytes(dataset("N"))
        self.output = source_dir
        result = self.run_builder("--force")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(source.read_bytes(), dataset("N"))


if __name__ == "__main__":
    unittest.main()
