"""Inventory all locked crates and assemble available notices without network access."""
from __future__ import annotations

import argparse
import collections
import hashlib
import os
from pathlib import Path
import re
import tarfile
import tomllib

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ.get("CARGO_HOME", Path.home() / ".cargo")) / "registry" / "cache"
REGISTRY = "registry+https://github.com/rust-lang/crates.io-index"
DOCUMENT = re.compile(r"^(?:licen[cs]es?|copying|unlicense|copyright|notice|third[-_]party[-_]notices)(?:[-_.].*)?$", re.I)


def license_files(package):
    """Read immutable published sources, not potentially modified extracted directories."""
    name = f"{package['name']}-{package['version']}"
    if package["source"] != REGISTRY:
        raise ValueError(f"{name}: unsupported registry or Git source")
    for archive in CACHE.glob(f"*/{name}.crate"):
        with archive.open("rb") as stream:
            checksum = hashlib.file_digest(stream, "sha256").hexdigest()
        if checksum == package["checksum"]:
            break
    else:
        raise ValueError(f"{name}: no verified archive, run cargo fetch --locked")
    files = {}
    with tarfile.open(archive, "r:gz") as crate:
        manifest = tomllib.loads(crate.extractfile(f"{name}/Cargo.toml").read().decode())["package"]
        if (manifest["name"], manifest["version"]) != (package["name"], package["version"]):
            raise ValueError(f"{name}: manifest does not match Cargo.lock")
        for member in crate:
            if not member.isfile() or not member.name.startswith(name + "/"):
                continue
            path = member.name[len(name) + 1:]
            file = Path(path)
            if not DOCUMENT.fullmatch(file.name) and path != manifest.get("license-file"):
                continue
            if file.suffix.lower() in {".rs", ".c", ".h", ".py", ".js"}:
                continue
            if member.size > 2_000_000:
                raise ValueError(f"{name}: oversized notice {path}")
            text = crate.extractfile(member).read().decode("utf-8-sig").replace("\r\n", "\n")
            if text.strip():
                files[path] = text
    expression = manifest.get("license") or manifest.get("license-file")
    if not expression:
        raise ValueError(f"{name}: no license declaration")
    return expression, files


def generate():
    data = tomllib.loads((ROOT / "Cargo.lock").read_text("utf8"))
    packages = sorted((p for p in data["package"] if "source" in p),
                      key=lambda p: (p["name"], p["version"]))
    counts = collections.Counter()
    references = collections.defaultdict(list)
    rows = []
    missing = 0
    for package in packages:
        expression, files = license_files(package)
        counts[expression] += 1
        name, version = package["name"], package["version"]
        url = f"https://crates.io/crates/{name}/{version}"
        if not files:
            missing += 1
        for path, text in sorted(files.items()):
            references[text].append(f"{name} {version} / {path}")
        rows.append(f"| [{name}]({url}) | {version} | {expression} | {len(files) or 'проверить'} |")
    inventory = [
        "# Состав зависимостей Rust", "",
        "Отчёт собран из Cargo.lock всех целевых ОС, включая тестовые и сборочные зависимости. "
        "Состав конкретного исполняемого файла может быть уже. Лицензия EGit здесь не определяется.", "",
        f"Проверено архивов crates.io по SHA-256 — {len(packages)}. "
        f"Без отдельного найденного текста — {missing}. "
        "Для этих пакетов проверьте репозиторий автора соответствующей версии. "
        "Число документов учитывает вложенные файлы и не означает проверку всех условий.", "",
        "Повторная сборка отчёта и текстов уведомлений описана в [аудите](audit-distribution.md).", "",
        "| Декларация в Cargo.toml | Версий пакетов |", "|---|---:|",
        *(f"| {key} | {n} |" for key, n in sorted(counts.items())), "",
        "| Пакет | Версия | Декларация | Документы |", "|---|---|---|---:|", *rows
    ]
    notices = [
        "EGit — third-party license inventory (all locked Rust targets)",
        "Generated from checksum-verified crates.io archives. Includes build-only dependencies.",
        "Review entries marked 'проверить' before binary redistribution. System components are separate.",
        *rows, ""
    ]
    for text, refs in references.items():
        notices.extend(["=" * 72, *refs, "", text, ""])
    print(f"{len(packages)} archives verified, {len(references)} distinct documents, {missing} for manual review")
    return "\n".join(inventory) + "\n", "\n".join(notices) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare inventory without writing files")
    args = parser.parse_args()
    inventory, notices = generate()
    report = ROOT / "docs" / "third-party.md"
    if args.check:
        if report.read_text("utf8") != inventory:
            raise SystemExit("Inventory outdated. Run python tools/third_party.py")
        return
    report.write_text(inventory, encoding="utf8", newline="\n")
    output = ROOT / "dist" / "THIRD_PARTY_NOTICES.txt"
    output.parent.mkdir(exist_ok=True)
    output.write_text(notices, encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()
