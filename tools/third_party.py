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
MPL_SOURCE = "https://www.mozilla.org/media/MPL/2.0/index.f75d2927d3c1.txt"
# Bind each supplement to a package, version and revision recorded inside
# its verified archive. Never reuse a previous release's notice after an update.
SUPPLEMENTS = {
    ("alloc-stdlib", "0.3.0"): ("rust-alloc-no-stdlib", "0a81fd6928ea3b33c8cd484aa4575d50ffb98012"),
    ("dlopen2", "0.8.2"): ("dlopen2", "cc80e4a0a90d499b677fdf7743699b4b3a43a989"),
    ("dlopen2_derive", "0.4.3"): ("dlopen2", "cc80e4a0a90d499b677fdf7743699b4b3a43a989"),
    ("selectors", "0.41.0"): ("MPL-2.0", "34d25f741765a0bdb894f8271852e633299352d8"),
    ("webview2-com", "0.39.1"): ("webview2-rs", "edc2caf886175ccaebe86078c9cfe1ae2a187328"),
    ("webview2-com-macros", "0.8.1"): ("webview2-rs", "dffa41a8a46d3f5565eefbff2de57d38d399f158"),
    ("webview2-com-sys", "0.39.1"): ("webview2-rs", "edc2caf886175ccaebe86078c9cfe1ae2a187328"),
}
SUPPLEMENT_SHA256 = {
    "rust-alloc-no-stdlib": "c0c56f26d9c051cac4d200c34c84e7ae9aaa853e01a982a1df08b09931e518ae",
    "dlopen2": "39fa265207450e77c62e90c5594a06c085b655d8374c7ced4bf7894b6bd95dd2",
    "MPL-2.0": "3f3d9e0024b1921b067d6f7f88deb4a60cbe7a78e76c64e3f1d7fc3b779b9d04",
    "webview2-rs": "0dcf41516e608bbcb6cdc5229feb7b86fe4a643b85e7df251133c93408fdac73",
}


def supplement(name, version, reference):
    key, sha = SUPPLEMENTS[name, version]
    if not reference.endswith("/tree/" + sha):
        raise ValueError(f"{name} {version}: unexpected revision / неожиданная ревизия")
    root = reference.replace("/tree/", "/blob/")
    url = MPL_SOURCE if key == "MPL-2.0" else root + "/LICENSE"
    local = f"licenses/{key}.txt"
    text = (ROOT / local).read_text("utf8")
    if hashlib.sha256(text.encode("utf8")).hexdigest() != SUPPLEMENT_SHA256[key]:
        raise ValueError(f"{local}: checksum mismatch / несовпадение контрольной суммы")
    source = root + "/selectors/lib.rs" if key == "MPL-2.0" else url
    return local, text, source, url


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
    supplements = []
    for package in packages:
        expression, files, headers, reference = license_files(package)
        counts[expression] += 1
        name, version = package["name"], package["version"]
        url = f"https://crates.io/crates/{name}/{version}"
        if not files and (name, version) in SUPPLEMENTS:
            local, text, source, origin = supplement(name, version, reference)
            files[origin] = text
            supplements.append(f"| {name} {version} | [Source / Источник]({source}) | [{local}](../{local}) |")
        if not files:
            missing.append(f"{name} {version}  {reference or url}")
            if headers:
                with_headers += 1
        for path, text in sorted((files | headers).items()):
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
        "Supplemental texts in licenses/ are pinned to the revisions from Cargo and verified by SHA-256. "
        f"The selectors header points to [Mozilla's MPL 2.0 text]({MPL_SOURCE}).", "",
        "See the [distribution audit](audit-distribution.md) to regenerate this report and the notices.", "",
        '<a id="russian"></a>', "",
        "# Состав зависимостей Rust", "",
        "Отчёт собран из Cargo.lock всех целевых ОС, включая тестовые и сборочные зависимости. "
        "Состав конкретного исполняемого файла может быть уже. Лицензия EGit здесь не определяется.", "",
        f"Проверка SHA-256 охватила все архивы crates.io ({len(packages)}). "
        f"Для {len(missing)} версий пакетов нужно вручную проверить исходники автора. "
        f"Для {with_headers} из них в уведомлениях приведены только заголовки исходных файлов. "
        "Число документов учитывает вложенные файлы и не означает проверку всех условий.", "",
        "Дополнительные тексты в licenses/ привязаны к ревизиям из Cargo и проверяются по SHA-256. "
        f"В заголовке selectors указана [лицензия MPL 2.0 от Mozilla]({MPL_SOURCE}).", "",
        "Повторная сборка отчёта и текстов уведомлений описана в [аудите](audit-distribution.md).", "",
        "| Cargo.toml declaration / Декларация в Cargo.toml | Package versions / Версий пакетов |", "|---|---:|",
        *(f"| {key} | {n} |" for key, n in sorted(counts.items())), "",
        "| Package / Пакет | Revision / Ревизия | Supplement / Дополнительный текст |",
        "|---|---|---|", *supplements, "",
        *table,
    ]
    notices = [
        "EGit third-party notices", "",
        "Generated from checksum-verified crates.io archives for all locked Rust targets, including build tools.",
        "Supplemental license texts come from the corresponding source revisions and Mozilla.",
        "System components are separate. Review flagged packages before distributing binaries.",
        "Source headers are partial notices. Upstream references use repository URLs or commit IDs from Cargo metadata.", "",
        "Уведомления о сторонних компонентах EGit", "",
        "Данные взяты из проверенных архивов crates.io для всех платформ, включая инструменты сборки.",
        "Дополнительные тексты взяты из соответствующих ревизий исходного кода и у Mozilla.",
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
