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
# Use the revision in the archive, except for two pre-VCS winapi packages.
# All original files in those two packages matched the Git tree byte for byte.
LEGACY_CHECKSUMS = {
    "winapi-i686-pc-windows-gnu": "ac3b87c63620426dd9b991e5ce0329eff545bccbbb34f3be09ff6fb6ab51b7b6",
    "winapi-x86_64-pc-windows-gnu": "712e227841d057c1ee1cd2fb22fa7e5a5461ae8e48fa2ca79ec42cfc1931183f",
}
UPSTREAM = {
    "libappindicator-sys": "tauri-apps/libappindicator-rs",
    "rsqlite-vfs": "Spxg/sqlite-wasm-rs",
}
LICENSE_MIT = {"jni-rs", "jni-sys", "libappindicator-rs", "ndk", "winapi-rs"}
SUPPLEMENTS = {
    ("alloc-stdlib", "0.3.0"): ("rust-alloc-no-stdlib", "0a81fd6928ea3b33c8cd484aa4575d50ffb98012"),
    ("block2", "0.6.2"): ("objc2", "b4167b582b2f75f9a1be75495c41b765344fd03c"),
    ("dispatch2", "0.3.1"): ("objc2", "8852b424193ca41602281b3d7540d7c8ed51e49a"),
    ("dlopen2", "0.8.2"): ("dlopen2", "cc80e4a0a90d499b677fdf7743699b4b3a43a989"),
    ("dlopen2_derive", "0.4.3"): ("dlopen2", "cc80e4a0a90d499b677fdf7743699b4b3a43a989"),
    ("jni", "0.22.5"): ("jni-rs", "f396f5a9d21583e62df38d78bb66b705167bdde3"),
    ("jni-macros", "0.22.5"): ("jni-rs", "f396f5a9d21583e62df38d78bb66b705167bdde3"),
    ("jni-sys-macros", "0.4.1"): ("jni-sys", "64d77b7a5f119d7b55b4e2c169a4668067ff59e6"),
    ("libappindicator-sys", "0.10.0"): ("libappindicator-rs", "d9cfa26a20f9f1f91869d0253acd7d5adeda9999"),
    ("ndk", "0.9.0"): ("ndk", "49bbbba16c58ff63cb8a0ad0eca5a9fb7ecaec25"),
    ("ndk-context", "0.1.1"): ("ndk", "10f2ba388fca20f7349996ebae26ccda7a6fda5c"),
    ("ndk-sys", "0.6.0+11769913"): ("ndk", "49bbbba16c58ff63cb8a0ad0eca5a9fb7ecaec25"),
    ("objc2", "0.6.5"): ("objc2", "d7d2fa23ceaa5e6096c923b081040e5d81b3b9df"),
    ("objc2-app-kit", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-cloud-kit", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-core-data", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-core-foundation", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-core-graphics", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-core-image", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-core-location", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-core-text", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-encode", "4.1.0"): ("objc2", "8d214f5477365ffcbcbb7de058c86ed9a518efb7"),
    ("objc2-exception-helper", "0.1.1"): ("objc2", "8d214f5477365ffcbcbb7de058c86ed9a518efb7"),
    ("objc2-foundation", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-io-surface", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-quartz-core", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-ui-kit", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-user-notifications", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("objc2-web-kit", "0.3.2"): ("objc2", "7b1abfd750a2cacaea71d6a56ecfb83cb7de560b"),
    ("rsqlite-vfs", "0.1.1"): ("sqlite-wasm-rs", "1bb309784f25c401ddf95131dcde4c4cdad7aee7"),
    ("selectors", "0.41.0"): ("MPL-2.0", "34d25f741765a0bdb894f8271852e633299352d8"),
    ("webview2-com", "0.39.1"): ("webview2-rs", "edc2caf886175ccaebe86078c9cfe1ae2a187328"),
    ("webview2-com-macros", "0.8.1"): ("webview2-rs", "dffa41a8a46d3f5565eefbff2de57d38d399f158"),
    ("webview2-com-sys", "0.39.1"): ("webview2-rs", "edc2caf886175ccaebe86078c9cfe1ae2a187328"),
    ("winapi-i686-pc-windows-gnu", "0.4.0"): ("winapi-rs", "9497609ef44cc9bcd16cd2411c0ee6ccaf5483aa"),
    ("winapi-x86_64-pc-windows-gnu", "0.4.0"): ("winapi-rs", "9497609ef44cc9bcd16cd2411c0ee6ccaf5483aa"),
}
SUPPLEMENT_SHA256 = {
    "MPL-2.0": "3f3d9e0024b1921b067d6f7f88deb4a60cbe7a78e76c64e3f1d7fc3b779b9d04",
    "dlopen2": "39fa265207450e77c62e90c5594a06c085b655d8374c7ced4bf7894b6bd95dd2",
    "jni-rs": "fea1d5bf3dd71605ce5d7d2ff695c1837e914c77195e523a86b5391716477960",
    "jni-sys": "1d85bd754b04ceec93e98e890edd1fa3c6a22e81bcb32135806beeccefa51cd1",
    "libappindicator-rs": "eb227437252b2a7a9c1fc342c93ade1f3d7ce38cc6dd754f613db07d53ceff0b",
    "ndk": "508a77d2e7b51d98adeed32648ad124b7b30241a8e70b2e72c99f92d8e5874d1",
    "objc2": "7f976f7e9cb2d87df7230606feb932c3f21ac0e664045a775b600046ff850c54",
    "rust-alloc-no-stdlib": "c0c56f26d9c051cac4d200c34c84e7ae9aaa853e01a982a1df08b09931e518ae",
    "sqlite-wasm-rs": "e1c1975c3474cce31722836f101a40ffaf1cc784e4d2f38ce3e77b9712934e78",
    "webview2-rs": "0dcf41516e608bbcb6cdc5229feb7b86fe4a643b85e7df251133c93408fdac73",
    "winapi-rs": "5b19674a1db628a475850a131956ed49521b744e3dda8f5a94141f9aba681219",
}


def verified_text(key):
    local = f"licenses/{key}.txt"
    text = (ROOT / local).read_text("utf8")
    if hashlib.sha256(text.encode("utf8")).hexdigest() != SUPPLEMENT_SHA256[key]:
        raise ValueError(f"{local}: checksum mismatch / несовпадение контрольной суммы")
    return local, text


def supplement(package, reference):
    name, version = package["name"], package["version"]
    key, sha = SUPPLEMENTS[name, version]
    if name in UPSTREAM and reference == sha:
        reference = f"https://github.com/{UPSTREAM[name]}/tree/{sha}"
    if name in LEGACY_CHECKSUMS:
        if package["checksum"] != LEGACY_CHECKSUMS[name] or reference != "https://github.com/retep998/winapi-rs":
            raise ValueError(f"{name}: unexpected legacy archive / неизвестный архив")
        reference += "/tree/" + sha
    if not reference.endswith("/tree/" + sha):
        raise ValueError(f"{name} {version}: unexpected revision / неожиданная ревизия")
    root = reference.replace("/tree/", "/blob/")
    filename = "LICENSE-MIT" if key in LICENSE_MIT else "LICENSE"
    if key == "objc2":
        filename = "LICENSE.md"
    url = MPL_SOURCE if key == "MPL-2.0" else f"{root}/{filename}"
    local, text = verified_text(key)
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
    mpl_sources = []
    supplements = []
    for package in packages:
        expression, files, headers, reference = license_files(package)
        counts[expression] += 1
        name, version = package["name"], package["version"]
        url = f"https://crates.io/crates/{name}/{version}"
        if not files and (name, version) in SUPPLEMENTS:
            local, text, source, origin = supplement(package, reference)
            files[origin] = text
            # objc2's LICENSE.md links to the MIT terms. Include the same
            # standard terms offline, using the unmodified text from ndk.
            if SUPPLEMENTS[name, version][0] == "objc2":
                files["MIT (https://opensource.org/license/MIT)"] = verified_text("ndk")[1]
            supplements.append(f"| {name} {version} | [Source / Источник]({source}) | [{local}](../{local}) |")
        if not files:
            missing.append(f"{name} {version}  {reference or url}")
        if expression == "MPL-2.0":
            mpl_sources.append(f"{name} {version}  https://crates.io/api/v1/crates/{name}/{version}/download")
        for path, text in sorted((files | headers).items()):
            references[text].append(f"{name} {version} / {path}")
        rows.append(f"| [{name}]({url}) | {version} | {expression} | {len(files)} |")
    if missing:
        raise ValueError("Missing license texts / Нет текстов лицензий\n" + "\n".join(missing))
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
        "Each package has an archived or supplemental document. "
        "Document counts include nested files and do not establish license compliance.", "",
        "Supplemental texts in licenses/ are pinned to upstream revisions and verified by SHA-256. "
        f"The selectors header points to [Mozilla's MPL 2.0 text]({MPL_SOURCE}).", "",
        "See the [distribution audit](audit-distribution.md) to regenerate this report and the notices.", "",
        '<a id="russian"></a>', "",
        "# Состав зависимостей Rust", "",
        "Отчёт собран из Cargo.lock всех целевых ОС, включая тестовые и сборочные зависимости. "
        "Состав конкретного исполняемого файла может быть уже. Лицензия EGit здесь не определяется.", "",
        f"Проверка SHA-256 охватила все архивы crates.io ({len(packages)}). "
        "Для каждого пакета найден документ в архиве или добавлен отдельный текст. "
        "Число документов учитывает вложенные файлы и не означает проверку всех условий.", "",
        "Дополнительные тексты в licenses/ привязаны к ревизиям исходного кода и проверяются по SHA-256. "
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
        "System components are separate. Third-party components retain their own licenses.",
        "Unmodified MPL-2.0 sources are available at the URLs below under the MPL-2.0 license.", "",
        "Уведомления о сторонних компонентах EGit", "",
        "Данные взяты из проверенных архивов crates.io для всех платформ, включая инструменты сборки.",
        "Дополнительные тексты взяты из соответствующих ревизий исходного кода и у Mozilla.",
        "Системные компоненты учитываются отдельно. Для сторонних компонентов действуют их собственные лицензии.",
        "Неизменённые исходники под MPL-2.0 доступны по ссылкам ниже на условиях этой лицензии.", "",
        *table, "",
        "MPL-2.0 source archives / Архивы исходников MPL-2.0", "", *mpl_sources, "",
        "Original notices / Исходные уведомления", "",
    ]
    for text, refs in references.items():
        notices.extend(["=" * 72, *refs, "", text, ""])
    print(f"{len(packages)} archives verified, {len(references)} distinct texts, {len(missing)} for manual review")
    print(f"Архивы ({len(packages)}), уникальные тексты ({len(references)}), ручная проверка ({len(missing)}).")
    notices.extend(["GitHub, GitLab and Forgejo marks from Simple Icons 13.21.0, CC0 1.0",
                    "https://github.com/simple-icons/simple-icons/tree/13.21.0",
                    "Lucide static 0.468.0", (ROOT / "crates/gui/ui/lucide-LICENSE.txt").read_text("utf8"),
                    "Git logo by Jason Long, https://git-scm.com/downloads/logos",
                    "CC BY 3.0 https://creativecommons.org/licenses/by/3.0/"])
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
