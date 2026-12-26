import hashlib
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from tools.reuse import REPO, trusted, unpack


class ReuseTests(unittest.TestCase):
    @patch("tools.reuse.api", return_value={"tree": {"sha": "abc"}})
    def test_only_successful_owner_pr_for_same_tree(self, api):
        repo = {"full_name": REPO}
        owner = {"login": "LunevNF"}
        run = dict(repository=repo, head_repository=repo, actor=owner, triggering_actor=owner,
                   event="pull_request", conclusion="success", head_sha="def", path=".github/workflows/release.yml")
        self.assertTrue(trusted(run, "abc"))
        api.assert_called_once_with("git/commits/def")
        self.assertFalse(trusted(run, "other"))
        for change in [dict(actor={"login": "external"}), dict(head_repository={"full_name": "fork"}),
                       dict(event="push"), dict(conclusion="failure"), dict(path="other.yml")]:
            self.assertFalse(trusted(run | change, "abc"))

    def test_verify_before_extracting(self):
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp) / "packages.zip"
            target = Path(tmp) / "out"
            with zipfile.ZipFile(archive, "w") as z:
                z.writestr("a.zip", b"archive")
            digest = "sha256:" + hashlib.sha256(archive.read_bytes()).hexdigest()
            with self.assertRaises(ValueError):
                unpack(archive, "wrong", ["a.zip"], target)
            with self.assertRaises(ValueError):
                unpack(archive, digest, ["b.zip"], target)
            self.assertFalse(target.exists())
            unpack(archive, digest, ["a.zip"], target)
            self.assertEqual((target / "a.zip").read_bytes(), b"archive")
