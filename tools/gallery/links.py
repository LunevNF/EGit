"""Pin public media URLs and check the gallery used by a release."""
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
PAGES = ("README.md", "docs/workflows.md", "docs/media/README.md", "docs/media/ru/README.md")
RAW = "https://raw.githubusercontent.com/LunevNF/EGit/"
MEDIA = re.compile(re.escape(RAW) + r"([^/]+)/docs/media/")


def revision(root=ROOT):
    refs = set()
    for name in PAGES:
        links = MEDIA.findall((root / name).read_text("utf8"))
        if not links:
            raise ValueError(f"No gallery links in {name}")
        refs.update(links)
    if len(refs) != 1 or not re.fullmatch("[0-9a-f]{40}", next(iter(refs))):
        raise ValueError(f"Expected one gallery commit, got {refs}")
    return refs.pop()


def pin(sha, root=ROOT):
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("Invalid gallery commit")
    for name in PAGES:
        page = root / name
        text = page.read_bytes().decode("utf8")
        page.write_bytes(MEDIA.sub(f"{RAW}{sha}/docs/media/", text).encode("utf8"))
    revision(root)


def docs_only(paths):
    return bool(paths) and all(p in ("README.md", "docs/workflows.md") or
                               p.startswith(("docs/media/", "tools/gallery/")) for p in paths)


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def inputs():
    # Only the bundled UI, demo avatar and generator determine the screenshots.
    return git("ls-tree", "HEAD", "--", "crates/gui/ui", "crates/gui/icons/icon.png", "tools/gallery")


def verify():
    sha = revision()
    subprocess.run(["git", "merge-base", "--is-ancestor", sha, "refs/remotes/origin/gallery"],
                   cwd=ROOT, check=True)
    if git("show", "-s", "--format=%b", sha) != inputs():
        raise ValueError("Gallery does not match the client. Prepare the release branch again.")
    files = set(git("ls-tree", "-r", "--name-only", sha, "docs/media").splitlines())
    for name in PAGES:
        for path in re.findall(re.escape(RAW + sha + "/") + r'([^)" ]+)', (ROOT / name).read_text("utf8")):
            if path not in files:
                raise ValueError(f"Missing gallery asset {path}")


if __name__ == "__main__":
    command, *args = sys.argv[1:]
    if command == "pin":
        pin(*args)
    elif command == "verify":
        verify()
    elif command == "inputs":
        print(inputs())
    elif command == "plan":
        paths = git("diff", "--no-renames", "--name-only", "-z", *args, "--").rstrip("\0").split("\0")
        print("docs_only=" + str(docs_only(paths)).lower())
    else:
        raise ValueError(command)
