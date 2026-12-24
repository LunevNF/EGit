import json
import os
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

if __package__:
    from .discover import discover
else:
    from discover import discover


def database(directory, branch="main"):
    for name in ("objects", "refs"):
        (directory / name).mkdir(parents=True)
    (directory / "HEAD").write_text(f"ref: refs/heads/{branch}\n", encoding="utf-8")


class ScanTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()

    def test_nested_and_overlap(self):
        outer = self.root / "outer"
        inner = outer / "nested" / "проект"
        database(outer / ".git")
        database(outer / ".git" / "hidden" / ".git")
        database(inner / ".git", "feature/Граф")
        rows = list(discover([self.root, outer]))
        self.assertEqual({row["path"] for row in rows}, {str(outer), str(inner)})
        self.assertEqual(len(rows), 2)
        self.assertEqual(list(discover([self.root], "гРАФ")), [
            dict(name=inner.name, path=str(inner), branch="feature/Граф", kind="repository")
        ])

    def test_linked_trees_and_bare(self):
        host = self.root / "host"
        database(host / ".git")
        module = host / "lib"
        module.mkdir()
        (module / ".git").write_text("gitdir: ../.git/modules/lib\n")
        database(host / ".git/modules/lib", "beta")
        tree = self.root / "copy"
        tree.mkdir()
        (tree / ".git").write_text("gitdir: ../host/.git/worktrees/copy")
        target = host / ".git/worktrees/copy"
        target.mkdir(parents=True)
        for name in ("gitdir", "commondir"):
            (target / name).touch()
        (target / "HEAD").write_text("a" * 40)
        database(self.root / "archive.git")
        database(self.root / "archive.git/objects/hidden/.git")
        self.assertEqual({r["name"]: (r["kind"], r["branch"]) for r in discover([self.root])},
                         {"lib": ("submodule", "beta"), "host": ("repository", "main"),
                          "copy": ("worktree", "@aaaaaaaaaaaa"), "archive.git": ("bare", "main")})
        self.assertEqual(next(discover([tree]))["branch"], "?")

    def test_only_metadata_read(self):
        database(self.root / ".git")
        (self.root / "notes").write_text("private")
        (self.root / ".git/hooks").mkdir()
        (self.root / ".git/hooks/post-checkout").touch()
        (self.root / "bad").mkdir()
        (self.root / "bad/.git").write_text("not a gitfile")
        opened = []
        original = Path.open

        def record(path, *args, **kwargs):
            opened.append(path)
            return original(path, *args, **kwargs)

        with patch.object(Path, "open", record), patch("subprocess.Popen", side_effect=AssertionError):
            self.assertEqual(len(list(discover([self.root]))), 1)
        self.assertEqual(set(opened), {self.root / ".git/HEAD", self.root / "bad/.git"})

    def test_symlinks(self):
        base = self.root / "base"
        database(base / ".git")
        outside = self.root / "outside"
        database(outside / ".git")
        link = base / "link"
        try:
            link.symlink_to(outside, target_is_directory=True)
        except OSError as error:
            self.skipTest(str(error))
        (base / ".git/HEAD").unlink()
        (base / ".git/HEAD").symlink_to(outside / ".git/HEAD")
        (base / "loop").symlink_to(base, target_is_directory=True)
        self.assertEqual([r["branch"] for r in discover([base, link])], ["?"])

    def test_cli_partial_result(self):
        database(self.root / "Проект/.git")
        command = [sys.executable, os.path.join(os.path.dirname(__file__), "discover.py"), "--json"]
        result = subprocess.run([*command, self.root, self.root / "missing"], capture_output=True)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(json.loads(result.stdout)[0]["name"], "Проект")
        self.assertTrue(result.stderr)
        self.assertEqual(subprocess.run(command, capture_output=True).returncode, 2)


if __name__ == "__main__":
    unittest.main()
