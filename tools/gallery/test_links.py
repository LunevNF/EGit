import tempfile
import unittest
from pathlib import Path

from tools.gallery.links import PAGES, RAW, docs_only, pin, revision


class GalleryTests(unittest.TestCase):
    def test_docs_only(self):
        for path in (*PAGES, "tools/gallery/build.py", "docs/media/ru/explorer.svg"):
            self.assertTrue(docs_only([path]))
        for path in (".github/workflows/release.yml", "crates/gui/ui/app.js",
                     "tools/gallery-old/script", "tools/release.py", "Cargo.lock"):
            self.assertFalse(docs_only(["README.md", path]))
        self.assertFalse(docs_only([]))

    def test_pins_both_languages_without_touching_other_links(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in PAGES:
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(f"{RAW}gallery/docs/media/tour.gif\n"
                                f"{RAW}gallery/docs/media/ru/projects.jpg\n{RAW}main/LICENSE")
            with self.assertRaises(ValueError):
                revision(root)
            with self.assertRaises(ValueError):
                pin("dev", root)
            for sha in ("a" * 40, "b" * 40):
                pin(sha, root)
                self.assertEqual(revision(root), sha)
                for name in PAGES:
                    text = (root / name).read_text()
                    self.assertEqual(text.count(sha), 2)
                    self.assertIn(f"{RAW}main/LICENSE", text)
            (root / PAGES[0]).write_text(f"{RAW}{'c'*40}/docs/media/tour.gif")
            with self.assertRaises(ValueError):
                revision(root)
