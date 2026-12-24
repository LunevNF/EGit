"""List local Git working trees and bare repositories without running Git."""

import argparse
import json
import os
import re
import stat
import sys
from pathlib import Path


def mode(path):
    """Treat all symlinks and Windows reparse points as absent."""
    try:
        info = path.lstat()
    except (FileNotFoundError, NotADirectoryError):
        return 0
    if getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
        return 0
    return 0 if stat.S_ISLNK(info.st_mode) else info.st_mode


def plain_directory(path):
    return all(stat.S_ISDIR(mode(p)) for p in [*reversed(path.parents), path])


def metadata(path):
    if not stat.S_ISREG(mode(path)):
        return ""
    with path.open("rb") as stream:
        raw = stream.read(4097)
    if len(raw) > 4096 or b"\0" in raw:
        return ""
    return raw.rstrip(b"\r\n").decode("utf-8", "replace")


def branch_at(directory):
    head = metadata(directory / "HEAD")
    if re.fullmatch(r"ref: refs/heads/[^\s\x00-\x1f\x7f]+", head):
        return head.removeprefix("ref: refs/heads/")
    if re.fullmatch(r"[a-fA-F0-9]{40}(?:[a-fA-F0-9]{24})?", head):
        return "@" + head[:12]
    return "?"


def has_database(path):
    return all(stat.S_ISDIR(mode(path / part)) for part in ("objects", "refs"))


def gitfile(marker, roots):
    line = metadata(marker)
    if not line.startswith("gitdir: ") or not line[8:].strip() or "\n" in line:
        return None
    target = Path(line[8:])
    if os.name == "nt" and (target.drive.startswith("\\") or
                            (target.drive and not target.is_absolute())):
        return None
    target = Path(os.path.abspath(marker.parent / target))
    if target.parent.name == "worktrees":
        kind = "worktree"
    elif "modules" in target.parts:
        kind = "submodule"
    else:
        kind = "gitfile"
    if not any(target.is_relative_to(root) for root in roots):
        return kind, "?"
    if not plain_directory(target):
        return kind, "?"
    if has_database(target) or (kind == "worktree" and
                               stat.S_ISREG(mode(target / "commondir")) and
                               stat.S_ISREG(mode(target / "gitdir"))):
        return kind, branch_at(target)
    return kind, "?"


def identify(path, names, roots):
    if ".git" in names:
        marker = path / ".git"
        marker_mode = mode(marker)
        if stat.S_ISDIR(marker_mode) and has_database(marker):
            return "repository", branch_at(marker)
        if stat.S_ISREG(marker_mode):
            return gitfile(marker, roots)
    if {"HEAD", "objects", "refs"} <= names and has_database(path):
        branch = branch_at(path)
        if branch != "?":
            return "bare", branch
    return None


def discover(paths, query="", warn=None):
    roots = []
    warn = warn or (lambda message: None)
    for value in paths:
        path = Path(os.path.abspath(value))
        try:
            if (os.name == "nt" and path.drive.startswith("\\")) or not plain_directory(path):
                warn(f"Skipped non-local, linked or missing directory: {path}")
            elif ".git" in (part.casefold() for part in path.parts):
                warn(f"Skipped Git metadata directory: {path}")
            else:
                roots.append(path)
        except OSError as error:
            warn(str(error))

    pending = list(roots)
    seen = set()
    query = query.casefold()
    while pending:
        path = pending.pop()
        if path in seen:
            continue
        seen.add(path)
        try:
            names = set()
            children = []
            with os.scandir(path) as entries:
                for entry in entries:
                    names.add(entry.name)
                    if entry.name.casefold() == ".git":
                        continue
                    try:
                        if entry.is_dir(follow_symlinks=False) and stat.S_ISDIR(mode(Path(entry.path))):
                            children.append(Path(entry.path))
                    except OSError as error:
                        warn(str(error))
        except OSError as error:
            warn(str(error))
            continue
        try:
            info = identify(path, names, roots)
        except OSError as error:
            warn(str(error))
            info = None
        if not info or info[0] != "bare":
            pending.extend(children)
        if info:
            kind, branch = info
            row = dict(name=path.name or str(path), path=str(path), branch=branch, kind=kind)
            if any(query in value.casefold() for value in row.values()):
                yield row


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roots", nargs="+", type=Path)
    parser.add_argument("--filter", default="", help="Substring of name, path, branch or kind")
    parser.add_argument("--json", action="store_true", help="Write a UTF-8 JSON array")
    args = parser.parse_args()
    warnings = []

    def report(message):
        warnings.append(message)
        print(ascii(message), file=sys.stderr)

    rows = sorted(discover(args.roots, args.filter, report), key=lambda r: r["path"].casefold())
    if args.json:
        print(json.dumps(rows, ensure_ascii=True, indent=2))
    else:
        for row in rows:
            line = "{kind:12} {branch:24} {path}".format(**row)
            print("".join(c if c.isprintable() else repr(c)[1:-1] for c in line))
    return 1 if warnings else 0


if __name__ == "__main__":
    sys.exit(main())
