"""Inventory locked crates and assemble notices offline.
Составить перечень зависимостей и собрать уведомления без доступа к сети.
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tarfile
import tomllib

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ.get("CARGO_HOME", Path.home() / ".cargo")) / "registry" / "cache"
REGISTRY = "registry+https://github.com/rust-lang/crates.io-index"
DOCUMENT = re.compile(r"^(?:licen[cs]es?|copying|unlicense|copyright|notice|third[-_]party[-_]notices)(?:[-_.].*)?$", re.I)
HEADER = re.compile(
    r"\A(?:/\* This Source Code Form is subject to the terms of the Mozilla Public.*?\*/"
    r"|// Copyright [^\n]+\n(?:// [^\n]+\n)*// except according to those terms\.)",
    re.S,
)


def source_reference(crate, name, manifest):
    """Provide an audit trail without fetching files outside the locked archive."""
    repo = manifest.get("repository", "")
    try:
        info = json.load(crate.extractfile(f"{name}/.cargo_vcs_info.json"))
    except KeyError:
        info = {}
    sha = info.get("git", {}).get("sha1", "")
    if not re.fullmatch(r"[a-f0-9]{40}", sha):
        sha = ""
    if not re.fullmatch(r"https://github.com/[\w.-]+/[\w.-]+", repo):
        return sha
    return f"{repo}/tree/{sha}" if sha else repo


def license_files(package):
    """Read immutable published sources, not potentially modified extracted directories."""
    name = f"{package['name']}-{package['version']}"
    if package["source"] != REGISTRY:
        raise ValueError(f"{name}: unsupported registry or Git source / неподдерживаемый реестр или источник Git")
    for archive in CACHE.glob(f"*/{name}.crate"):
        with archive.open("rb") as stream:
            checksum = hashlib.file_digest(stream, "sha256").hexdigest()
        if checksum == package["checksum"]:
            break
    else:
        raise ValueError(f"{name}: no verified archive / нет проверенного архива. "
                         "Run / выполните cargo fetch --locked")
    files = {}
    headers = {}
    with tarfile.open(archive, "r:gz") as crate:
        manifest = tomllib.loads(crate.extractfile(f"{name}/Cargo.toml").read().decode())["package"]
        if (manifest["name"], manifest["version"]) != (package["name"], package["version"]):
            raise ValueError(f"{name}: manifest does not match Cargo.lock / манифест не совпадает с Cargo.lock")
        for member in crate:
            if not member.isfile() or not member.name.startswith(name + "/"):
                continue
            path = member.name[len(name) + 1:]
            file = Path(path)
            source = path in {"src/lib.rs", "lib.rs", "build.rs"}
            authors = path == "AUTHORS"
            if not (source or authors or DOCUMENT.fullmatch(file.name) or path == manifest.get("license-file")):
                continue
            if source:
                # Only quote a recognized license header, never the source body.
                prefix = crate.extractfile(member).read(4096).decode("utf-8-sig", "replace")
                if match := HEADER.match(prefix.replace("\r\n", "\n")):
                    headers[path + " (header)"] = match.group()
                continue
            if file.suffix.lower() in {".rs", ".c", ".h", ".py", ".js"}:
                continue
            if member.size > 2_000_000:
                raise ValueError(f"{name}: oversized notice / слишком большой файл уведомления {path}")
            text = crate.extractfile(member).read().decode("utf-8-sig").replace("\r\n", "\n")
            if authors and not ("AUTHORS-MIT:" in text and "Permission is hereby granted" in text):
                continue
            if text.strip():
                files[path] = text
        reference = source_reference(crate, name, manifest) if not files else ""
    expression = manifest.get("license") or manifest.get("license-file")
    if not expression:
        raise ValueError(f"{name}: no license declaration / отсутствует декларация лицензии")
    return expression, files, headers if not files else {}, reference


def generate():
    data = tomllib.loads((ROOT / "Cargo.lock").read_text("utf8"))
    packages = sorted((p for p in data["package"] if "source" in p),
                      key=lambda p: (p["name"], p["version"]))
    counts = collections.Counter()
    references = collections.defaultdict(list)
    rows = []
    missing = []
    with_headers = 0
    for package in packages:
        expression, files, headers, reference = license_files(package)
        counts[expression] += 1
        name, version = package["name"], package["version"]
        url = f"https://crates.io/crates/{name}/{version}"
        if not files:
            missing.append(f"{name} {version}  {reference or url}")
        if headers:
            with_headers += 1
        for path, text in sorted((files or headers).items()):
            references[text].append(f"{name} {version} / {path}")
        status = str(len(files)) if files else "Review / Проверить"
        rows.append(f"| [{name}]({url}) | {version} | {expression} | {status} |")
    table = [
        "| Package / Пакет | Version / Версия | Declaration / Декларация | Documents / Документы |",
        "|---|---|---|---:|", *rows,
    ]
    inventory = [
        "[English](#english) | [Русский](#russian)", "",
        '<a id="english"></a>', "",
        "# Rust dependency inventory", "",
        "This report covers Cargo.lock for all targets, including test and build dependencies. "
        "An individual binary may contain fewer components. EGit has its own license.", "",
        f"Verified {len(packages)} crates.io archives against SHA-256 checksums. "
        f"{len(missing)} package versions require manual review of the upstream sources. "
        f"For {with_headers} of them the notices include only source headers. "
        "Document counts include nested files and do not establish license compliance.", "",
        "See the [distribution audit](audit-distribution.md) to regenerate this report and the notices.", "",
        '<a id="russian"></a>', "",
        "# Состав зависимостей Rust", "",
        "Отчёт собран из Cargo.lock всех целевых ОС, включая тестовые и сборочные зависимости. "
        "Состав конкретного исполняемого файла может быть уже. Лицензия EGit здесь не определяется.", "",
        f"Проверка SHA-256 охватила все архивы crates.io ({len(packages)}). "
        f"Для {len(missing)} версий пакетов нужно вручную проверить исходники автора. "
        f"Для {with_headers} из них в уведомлениях приведены только заголовки исходных файлов. "
        "Число документов учитывает вложенные файлы и не означает проверку всех условий.", "",
        "Повторная сборка отчёта и текстов уведомлений описана в [аудите](audit-distribution.md).", "",
        "| Cargo.toml declaration / Декларация в Cargo.toml | Package versions / Версий пакетов |", "|---|---:|",
        *(f"| {key} | {n} |" for key, n in sorted(counts.items())), "",
        *table,
    ]
    notices = [
        "EGit third-party notices", "",
        "Generated from checksum-verified crates.io archives for all locked Rust targets, including build tools.",
        "System components are separate. Review flagged packages before distributing binaries.",
        "Source headers are partial notices. Upstream references use repository URLs or commit IDs from Cargo metadata.", "",
        "Уведомления о сторонних компонентах EGit", "",
        "Данные взяты из проверенных архивов crates.io для всех платформ, включая инструменты сборки.",
        "Системные компоненты учитываются отдельно. До распространения сборок проверьте отмеченные пакеты.",
        "Заголовки исходных файлов содержат частичные уведомления. Адреса и SHA взяты из метаданных Cargo.", "",
        *table, "",
        "Manual review / Ручная проверка", "", *missing, "",
        "Original notices / Исходные уведомления", "",
    ]
    for text, refs in references.items():
        notices.extend(["=" * 72, *refs, "", text, ""])
    print(f"{len(packages)} archives verified, {len(references)} distinct texts, {len(missing)} for manual review")
    print(f"Архивы ({len(packages)}), уникальные тексты ({len(references)}), ручная проверка ({len(missing)}).")
    return "\n".join(inventory) + "\n", "\n".join(notices) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--check", action="store_true",
                        help="Check inventory and notices without writing files.\nПроверить отчёт и уведомления без записи.")
    args = parser.parse_args()
    inventory, notices = generate()
    report = ROOT / "docs" / "third-party.md"
    output = ROOT / "dist" / "THIRD_PARTY_NOTICES.txt"
    if args.check:
        for path, expected in ((report, inventory), (output, notices)):
            if not path.is_file() or path.read_text("utf8") != expected:
                raise SystemExit(f"{path.name} missing or outdated. Run python tools/third_party.py\n"
                                 f"Файл {path.name} отсутствует или устарел. Выполните python tools/third_party.py")
        return
    report.write_text(inventory, encoding="utf8", newline="\n")
    output.parent.mkdir(exist_ok=True)
    output.write_text(notices, encoding="utf8", newline="\n")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        if not stream.isatty():
            stream.reconfigure(encoding="utf-8")
    main()
