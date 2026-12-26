"""GitHub release commands. Only the publish step needs write access."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

REPO = "LunevNF/EGit"


def merged(pulls, sha):
    return next((pr["number"] for pr in pulls if pr["merged_at"]
                 and pr["base"]["ref"] == "main" and pr["base"]["repo"]["full_name"] == REPO
                 and pr["merge_commit_sha"] == sha), None)


def next_version(base, tags):
    series, patch = base.rsplit(".", 1)
    pattern = re.compile(r"v" + re.escape(series) + r"\.(\d+)")
    previous = [int(m[1]) for tag in tags if (m := pattern.fullmatch(tag))]
    number = max(int(patch), max(previous, default=-1) + 1)
    if number > 65535:
        raise ValueError("Invalid patch number for Windows")
    return f"{series}.{number}"


def version():
    base = json.loads(Path("crates/gui/tauri.conf.json").read_text("utf8"))["version"]
    # Squashed dev and main have separate histories. PRs target the next main
    # release. On push exclude this merge's own tag so reruns are stable.
    base_ref = "refs/remotes/origin/main" if os.environ.get("GITHUB_EVENT_NAME") == "pull_request" else "HEAD^1"
    tags = subprocess.check_output(["git", "tag", "--merged", base_ref, "--list",
                                    "v" + base.rsplit(".", 1)[0] + ".*"], text=True)
    return next_version(base, tags.splitlines())


def stamp(value):
    if not re.fullmatch(r"\d+\.\d+\.\d+", value):
        raise ValueError("Invalid version")
    configs = {
        "Cargo.toml": (r'(?m)^version = "[\d.]+"', f'version = "{value}"', 1),
        "Cargo.lock": (r'(?m)^(name = "egit-(?:core|gui|tui)"\n)version = "[\d.]+"',
                       rf'\g<1>version = "{value}"', 3),
        "crates/gui/tauri.conf.json": (r'"version": "[\d.]+"', f'"version": "{value}"', 1),
    }
    for path, (pattern, replacement, expected) in configs.items():
        updated, count = re.subn(pattern, replacement, Path(path).read_text("utf8"))
        if count != expected:
            raise ValueError(f"Unexpected version fields in {path}")
        Path(path).write_bytes(updated.encode())


def assets(value):
    return [
        f"EGit-{value}-windows-x64-setup.exe",
        "EGit-x86_64-pc-windows-msvc.zip",
        f"egit_{value}_amd64.deb",
        f"egit-terminal_{value}_amd64.deb",
        "EGit-x86_64-unknown-linux-gnu.tar.gz",
        "THIRD_PARTY_NOTICES.txt",
    ]


def manifest(folder, value):
    files = sorted(assets(value))
    if sorted(p.name for p in folder.iterdir() if p.name != "SHA256SUMS") != files:
        raise ValueError("Incomplete or unexpected package set")
    lines = []
    for name in files:
        path = folder / name
        if path.is_symlink() or not path.is_file() or not path.stat().st_size:
            raise ValueError(f"Invalid file: {name}")
        with path.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        lines.append(f"{digest}  {name}\n")
    return "".join(lines).encode("ascii")


def downloads(value):
    base = f"https://github.com/{REPO}/releases/download/v{value}"
    exe, portable, deb, terminal, archive, notices = assets(value)
    return (f"[Debian / Ubuntu x64 (.deb)]({base}/{deb}) | [CLI + TUI (.deb)]({base}/{terminal}) | [Linux x64 (.tar.gz)]({base}/{archive})\n\n"
            f"[Windows x64 (.exe)]({base}/{exe}) | [Windows x64 (.zip)]({base}/{portable})\n\n"
            f"[SHA256SUMS]({base}/SHA256SUMS) | [THIRD_PARTY_NOTICES]({base}/{notices})")


def release_notes(value, pr, sha):
    links = downloads(value)
    readme = (Path(__file__).resolve().parents[1] / "README.md").read_text("utf8")
    gallery = re.search(r"https://raw[.]githubusercontent[.]com/LunevNF/EGit/([a-f0-9]{40})/docs/media/", readme)[1]
    return (f"## Download EGit {value}\n\n{links}\n\n"
            f"Choose one DEB. The terminal package runs without a desktop. Release from PR #{pr}. The packages are unsigned. Verify SHA256SUMS before installing. "
            "Tags lists source archives. Use the links above for ready-to-run packages.\n\n"
            f"[Gallery](https://github.com/LunevNF/EGit/tree/{gallery}/docs/media) | "
            f"[Animated tour](https://raw.githubusercontent.com/LunevNF/EGit/{gallery}/docs/media/tour.gif)\n\n"
            f"## Скачать EGit {value}\n\n{links}\n\n"
            f"Выберите один DEB. Терминальный пакет работает без графической среды. Релиз из PR #{pr}. Пакеты без цифровой подписи. Перед установкой сверьте SHA256SUMS. "
            "В Tags находятся архивы исходников. Готовые пакеты доступны по ссылкам выше.\n\n"
            f"[Галерея](https://github.com/LunevNF/EGit/tree/{gallery}/docs/media/ru) | "
            f"[Демонстрация](https://raw.githubusercontent.com/LunevNF/EGit/{gallery}/docs/media/ru/tour.gif)\n\n"
            f"[LunevNF on Telegram / Telegram разработчика](https://t.me/LNF777)\n\nCommit / Коммит: {sha}")


def should_mark_latest(value, latest):
    if not latest or not re.fullmatch(r"v[0-9]+[.][0-9]+[.][0-9]+", latest):
        return True
    return tuple(map(int, value.split("."))) >= tuple(map(int, latest[1:].split(".")))


def publish(value, pr):
    sha = os.environ["GITHUB_SHA"]
    if (os.environ["GITHUB_REPOSITORY"] != REPO or os.environ["GITHUB_REF"] != "refs/heads/main"
            or not re.fullmatch("[a-f0-9]{40}", sha) or value != version()):
        raise ValueError("Unexpected release context")
    if subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip() != sha:
        raise ValueError("Unexpected checkout")

    def gh(*args):
        return subprocess.check_output(["gh", *args, "--repo", REPO], text=True).strip()

    def api(route):
        return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{route}"]))

    if merged([api(f"pulls/{pr}")], sha) != pr:
        raise ValueError("This commit is not the selected merge")
    folder = Path("dist")
    sums = manifest(folder, value)
    (folder / "SHA256SUMS").write_bytes(sums)
    tag = "v" + value
    notes = release_notes(value, pr, sha)
    releases = json.loads(gh("release", "list", "--limit", "100", "--json", "tagName,isDraft"))
    existing = next((r for r in releases if r["tagName"] == tag), None)
    if existing:
        target = gh("release", "view", tag, "--json", "targetCommitish", "--jq", ".targetCommitish")
        if target != sha:
            raise ValueError("Release points to another commit")
        if not existing["isDraft"]:
            print("Already published", tag)
            return
    else:
        gh("release", "create", tag, "--draft", "--target", sha,
           "--title", f"EGit {tag}", "--notes", notes)
    gh("release", "upload", tag, "--clobber", *map(str, folder.iterdir()))
    with tempfile.TemporaryDirectory() as temp:
        gh("release", "download", tag, "--dir", temp)
        if manifest(Path(temp), value) != sums or (Path(temp) / "SHA256SUMS").read_bytes() != sums:
            raise ValueError("Release verification failed")
    # An older build can finish after a newer merge.
    published = json.loads(gh("release", "list", "--limit", "100", "--json", "tagName,isLatest"))
    latest = next((r["tagName"] for r in published if r["isLatest"]), None)
    print(gh("release", "edit", tag, "--draft=false", "--prerelease=false",
             "--latest" if should_mark_latest(value, latest) else "--latest=false"))


if __name__ == "__main__":
    command = sys.argv[1]
    if command == "version":
        print("version=" + version())
    elif command == "merged":
        found = merged(json.load(sys.stdin), sys.argv[2])
        if found:
            print(f"merged={int(found)}")
    elif command == "stamp":
        stamp(sys.argv[2])
    elif command == "publish":
        publish(sys.argv[2], int(sys.argv[3]))
    else:
        raise SystemExit("Unknown command")
