"""Restore verified packages only from a successful first-party PR with identical sources."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile
import zlib

from tools.release import REPO, assets


def api(route):
    return json.loads(subprocess.check_output(
        ["gh", "api", f"repos/{REPO}/{route}"], timeout=30))


def trusted(run, tree):
    owner = REPO.split("/")[0]
    return (run["path"] == ".github/workflows/release.yml"
            and run["event"] == "pull_request" and run["conclusion"] == "success"
            and run["repository"]["full_name"] == run["head_repository"]["full_name"] == REPO
            and run["actor"]["login"] == run["triggering_actor"]["login"] == owner
            and api("git/commits/" + run["head_sha"])["tree"]["sha"] == tree)


def unpack(path, digest, expected, target):
    with path.open("rb") as stream:
        if digest != "sha256:" + hashlib.file_digest(stream, "sha256").hexdigest():
            raise ValueError("Artifact digest mismatch")
    with zipfile.ZipFile(path) as archive:
        if sorted(archive.namelist()) != sorted(expected):
            raise ValueError("Unexpected files")
        target.mkdir()
        for name in expected:
            if not 0 < archive.getinfo(name).file_size <= 512 * 1024**2:
                raise ValueError("Invalid file size")
            with archive.open(name) as src, (target / name).open("xb") as dst:
                shutil.copyfileobj(src, dst)


def restore(platform, tree, version):
    name = f"verified-{platform}-{tree}-{version}"
    files = assets(version)
    expected = files[:2] + files[-1:] if platform == "windows-2022" else files[2:]
    for item in api(f"actions/artifacts?name={name}&per_page=10")["artifacts"]:
        if item["expired"] or item["name"] != name or not item.get("digest"):
            continue
        run_id = item["workflow_run"]["id"]
        if str(run_id) == os.environ["GITHUB_RUN_ID"] or not trusted(api(f"actions/runs/{run_id}"), tree):
            continue
        with tempfile.TemporaryDirectory(dir=".") as tmp:
            archive = Path(tmp) / "artifact.zip"
            with archive.open("wb") as stream:
                subprocess.run(["gh", "api", f"repos/{REPO}/actions/artifacts/{item['id']}/zip"],
                               stdout=stream, timeout=240, check=True)
            out = Path(tmp) / "packages"
            unpack(archive, item["digest"], expected, out)
            out.rename("dist")
        print(f"Verified {name} from run {run_id}")
        return True
    return False


if __name__ == "__main__":
    tree = subprocess.check_output(["git", "rev-parse", "HEAD^{tree}"], text=True).strip()
    hit = False
    if os.environ["GITHUB_REPOSITORY"] == REPO:
        try:
            hit = restore(sys.argv[1], tree, os.environ["EGIT_RELEASE_VERSION"])
        except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError, zipfile.BadZipFile, zlib.error, EOFError) as exc:
            print(f"Artifact unavailable ({type(exc).__name__}), building from source")
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf8") as output:
        print(f"tree={tree}", file=output)
        print(f"hit={str(hit).lower()}", file=output)
