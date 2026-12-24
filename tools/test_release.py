import tempfile
import unittest
from pathlib import Path
from tools.release import REPO, assets, manifest, merged, release_notes, version


class ReleaseTests(unittest.TestCase):
    def test_bilingual_downloads_match_assets(self):
        value = version(37)
        notes = release_notes(value, 9, "a" * 40)
        for name in assets(value) + ["SHA256SUMS"]:
            self.assertEqual(notes.count(f"/releases/download/v{value}/{name})"), 2)

    def test_only_exact_main_merge(self):
        pr = dict(number=9, merged_at="2026-01-01", merge_commit_sha="abc",
                  base={"ref": "main", "repo": {"full_name": REPO}})
        self.assertEqual(merged([pr], "abc"), 9)
        self.assertIsNone(merged([], "abc"))
        for override in [dict(merged_at=None), dict(merge_commit_sha="def"),
                         dict(base={"ref": "dev"}), dict(base={"ref": "main", "repo": {"full_name": "fork"}})]:
            self.assertIsNone(merged([pr | override], "abc"))

    def test_missing_empty_extra_and_changed(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)
            value = version(1)
            for name in [f"EGit-{value}-windows-x64-setup.exe", "EGit-x86_64-pc-windows-msvc.zip",
                         f"egit_{value}_amd64.deb", f"egit-terminal_{value}_amd64.deb", "EGit-x86_64-unknown-linux-gnu.tar.gz"]:
                (path / name).write_bytes(b"test")
            with self.assertRaises(ValueError):
                manifest(path, value)
            notices = path / "THIRD_PARTY_NOTICES.txt"
            notices.touch()
            with self.assertRaises(ValueError):
                manifest(path, value)
            notices.write_bytes(b"first")
            before = manifest(path, value)
            notices.write_bytes(b"second")
            self.assertNotEqual(before, manifest(path, value))
            (path / "extra").touch()
            with self.assertRaises(ValueError):
                manifest(path, value)

    def test_version(self):
        self.assertTrue(version(12).endswith(".12"))
        for invalid in [0, -1, 65536]:
            with self.assertRaises(ValueError):
                version(invalid)
