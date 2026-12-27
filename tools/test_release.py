import json
import os
import tempfile
import unittest
from contextlib import chdir
from pathlib import Path
from unittest.mock import patch
from tools.release import REPO, assets, manifest, merged, publish, release_notes, should_mark_latest, next_version, version


class ReleaseTests(unittest.TestCase):
    def test_bilingual_downloads_match_assets(self):
        value = "1.3.0"
        notes = release_notes(value, 9, "a" * 40)
        self.assertNotRegex(notes.lower(), "preview|предварительн")
        self.assertIn("unsigned", notes)
        self.assertIn("без цифровой подписи", notes)
        for name in assets(value) + ["SHA256SUMS"]:
            self.assertEqual(notes.count(f"/releases/download/v{value}/{name})"), 2)

    def test_latest_preserves_newer_releases(self):
        self.assertTrue(should_mark_latest("0.1.10", None))
        self.assertTrue(should_mark_latest("0.1.10", "v0.1.9"))
        self.assertFalse(should_mark_latest("0.1.9", "v0.1.10"))
        self.assertFalse(should_mark_latest("0.1.99", "v0.2.0"))

    def test_only_verified_draft_becomes_a_regular_release(self):
        value = "1.3.0"
        sha = "a" * 40
        env = dict(GITHUB_REPOSITORY=REPO, GITHUB_REF="refs/heads/main",
                   GITHUB_SHA=sha)
        edits = []

        def run(args, **kwargs):
            if args[0] == "git":
                return "" if args[1] == "tag" else sha
            if args[1] == "api":
                return json.dumps(dict(number=9, merged_at="today", merge_commit_sha=sha,
                                       base={"ref": "main", "repo": {"full_name": REPO}}))
            action = args[2]
            if action == "list":
                return "[]"
            if action == "create":
                self.assertIn("--draft", args)
                self.assertNotIn("--prerelease", args)
                self.assertIn(f"EGit v{value}", args)
            elif action == "download":
                folder = Path(args[args.index("--dir") + 1])
                for path in Path("dist").iterdir():
                    (folder / path.name).write_bytes(path.read_bytes())
                if corrupt:
                    (folder / "SHA256SUMS").write_bytes(b"bad")
            elif action == "edit":
                edits.append(args)
            else:
                self.assertEqual(action, "upload")
            return ""

        with tempfile.TemporaryDirectory() as temp, chdir(temp), patch.dict(os.environ, env), \
                patch("tools.release.subprocess.check_output", side_effect=run):
            config = Path("crates/gui/tauri.conf.json")
            config.parent.mkdir(parents=True)
            config.write_text(json.dumps({"version": value}), encoding="utf8")
            Path("dist").mkdir()
            for name in assets(value):
                Path("dist", name).write_bytes(b"package")
            corrupt = True
            with self.assertRaisesRegex(ValueError, "verification failed"):
                publish(value, 9)
            self.assertFalse(edits)
            corrupt = False
            publish(value, 9)
            self.assertEqual(len(edits), 1)
            for flag in ["--draft=false", "--prerelease=false", "--latest"]:
                self.assertIn(flag, edits[0])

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
            value = "1.3.0"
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

    @patch("tools.release.subprocess.check_output", return_value="v1.3.0\n")
    def test_version_source(self, git):
        for event, ref in [("pull_request", "refs/remotes/origin/main"), ("push", "HEAD^1")]:
            with patch.dict(os.environ, GITHUB_EVENT_NAME=event):
                version()
                self.assertEqual(git.call_args.args[0][3], ref)

    def test_version(self):
        tags = ["v0.2.66", "v1.30.5", "v1.3.1-rc1"]
        self.assertEqual(next_version("1.3.0", tags), "1.3.0")
        self.assertEqual(next_version("1.3.0", ["v1.3.0"]), "1.3.1")
        self.assertEqual(next_version("1.3.0", ["v1.3.10", "v1.3.9"]), "1.3.11")
        self.assertEqual(next_version("1.3.5", ["v1.3.3"]), "1.3.5")
        with self.assertRaises(ValueError):
            next_version("1.3.0", ["v1.3.65535"])
