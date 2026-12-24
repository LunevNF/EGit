#!/usr/bin/python3
"""Exercise integration with stub launchers in an isolated, unprivileged home."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET


def verify_package(package, root):
    dest = root / "usr/lib/mysoft-egit"
    assert (root / "usr/bin/egit-desktop").resolve() == (dest / "egit-desktop").resolve()
    for role, name in (("gui", "EGit"), ("tui", "EGit TUI")):
        entry = root / f"usr/share/applications/mysoft-egit-{role}.desktop"
        assert f"Name={name}\n" in entry.read_text()
        assert f"Exec=/usr/bin/egit-desktop {role} %f\n" in entry.read_text()
    assert not (root / "etc/xdg/autostart").exists()
    assert not (root / "usr/lib/systemd").exists()
    for path in ("egit-desktop", "nautilus.sh"):
        assert (package / path).read_bytes() == (dest / path).read_bytes()
    icons = list((dest / "menu-icons").glob("*.svg"))
    assert len(icons) == 14
    for icon in icons:
        ET.parse(icon)
        assert icon.read_bytes() == (package / "menu-icons" / icon.name).read_bytes()


def exercise(package, sandbox):
    uid = os.getuid() or 65534
    gid = os.getgid() or 65534
    identity = {} if os.getuid() else dict(user=uid, group=gid, extra_groups=[])
    home = sandbox / "Home"
    desktop = home / "Рабочий стол"
    config = home / "custom config"
    data = home / "custom data"
    profile = config / "MySoft/EGit"
    menu = data / "nautilus/scripts/EGit"
    apps = data / "applications"
    launcher = desktop / "EGit.desktop"
    portable = sandbox / "EGit 100% build"
    for folder in (desktop, profile, portable):
        folder.mkdir(parents=True)
    for name in ("egit-desktop", "nautilus.sh"):
        shutil.copyfile(package / name, portable / name)
        (portable / name).chmod(0o755)
    shutil.copytree(package / "menu-icons", portable / "menu-icons")
    for name in ("egit-gui", "egit-tui"):
        binary = portable / name
        binary.write_text('#!/bin/sh\nprintf "%s\\n" "$@"\n')
        binary.chmod(0o755)
    prefs = config / "user-dirs.dirs"
    prefs.write_text('XDG_DESKTOP_DIR="$HOME/Рабочий стол"\n')
    if not os.getuid():
        for path in [sandbox, *sandbox.rglob("*")]:
            os.chown(path, uid, gid)
    env = dict(HOME=str(home), XDG_CONFIG_HOME=str(config), XDG_DATA_HOME=str(data),
               PATH="/usr/bin:/bin", LANG="C.UTF-8")
    helper = portable / "egit-desktop"

    def run(*args, ok=True, program=helper):
        result = subprocess.run([program, *args], env=env, cwd=home, capture_output=True,
                                text=True, timeout=15, **identity)
        assert (result.returncode == 0) == ok, (args, result.stderr)
        return result.stdout.strip()

    if not os.getuid():
        assert subprocess.run([helper, "install"], env=env, capture_output=True).returncode != 0
    assert run("gui", "test file") == "test file"
    assert launcher.exists() and "Name=EGit\n" in launcher.read_text()
    assert len(list(apps.glob("*.desktop"))) == 2
    subprocess.run(["desktop-file-validate", launcher, *apps.glob("*.desktop")], check=True)
    assert not (config / "autostart").exists()
    assert len([p for p in menu.iterdir() if not p.name.startswith(".")]) == 14
    marker = launcher.stat().st_ino
    run("install")
    assert launcher.stat().st_ino == marker
    sample = home / "example $(exit 4).txt"
    sample.write_text("keep")
    assert run(sample, program=menu / "Compare with HEAD") == f"{sample}\n--head"
    assert run(home, program=menu / "Find nested repositories") == f"{home}\n--projects"
    run(home, program=menu / "Stage file...", ok=False)
    original = (portable / "nautilus.sh").read_text()
    (portable / "nautilus.sh").write_text(original + "\n# Updated package\n")
    for language in ("ru", "zh", "ar", "es", "de", "fr", "en"):
        (profile / "language").write_text(language)
        run("install")
        assert (menu / ".language").read_text().strip() == language
        assert len(list(menu.iterdir())) == 16
    assert "Updated package" in (menu / "Changes").read_text()
    (profile / "language").unlink()
    env.update(LANGUAGE="it:Ru_RU.UTF-8:fr", LC_ALL="de_DE", LC_MESSAGES="zh-Hans", LANG="ar_EG")
    assert run(sample, program=menu / "Changes") == f"{sample}\n--changes"
    assert (menu / "Изменения").exists() and not (menu / "Changes").exists()
    assert not (profile / "language").exists()
    env["LANGUAGE"] = "it:pt_BR"
    run("refresh")
    assert (menu / ".language").read_text().strip() == "en"
    (profile / "language").write_text("invalid")
    for key, expected in (("LANGUAGE", "de"), ("LC_ALL", "zh"), ("LC_MESSAGES", "ar"), ("LANG", "en")):
        del env[key]
        run("gui")
        assert (menu / ".language").read_text().strip() == expected
    env.update(LANGUAGE="fr_CA", LANG="C.UTF-8")
    (profile / "language").write_text("es")
    run("refresh")
    assert (menu / ".language").read_text().strip() == "es"
    assert len(list(menu.iterdir())) == 16
    personal = menu / "user-owned"
    personal.write_text("keep")
    launcher.write_text("custom")
    run("remove", ok=False)
    assert launcher.read_text() == "custom"
    launcher.unlink()
    launcher.symlink_to(sample)
    run("install", ok=False)
    assert sample.read_text() == "keep"
    launcher.unlink()
    run("install", "--no-desktop", "--no-nautilus")
    assert personal.read_text() == "keep" and list(menu.iterdir()) == [personal]
    assert run("tui", "argument") == "argument"
    assert not launcher.exists() and not (menu / ".location").exists()
    run("remove")
    assert not list(apps.glob("*.desktop"))
    assert not json.loads((profile / "desktop-integration.json").read_text())["options"]
    run("refresh")
    run("gui")
    assert not launcher.exists()
    personal.unlink()
    menu.rmdir()
    prefs.write_text('XDG_DESKTOP_DIR="$HOME/"\n')
    (profile / "language").write_text("en")
    run("install", "--no-menu")
    assert not (home / "EGit.desktop").exists()
    assert not list(apps.glob("*.desktop"))
    run("remove", program=portable / "nautilus.sh")
    assert not menu.exists()
    run("install", program=portable / "nautilus.sh")
    assert (menu / "Changes").is_file()
    run("remove")
    assert sample.read_text() == "keep"


if __name__ == "__main__":
    package = Path(sys.argv[1]).resolve()
    if len(sys.argv) > 2:
        verify_package(package, Path(sys.argv[2]).resolve())
    with tempfile.TemporaryDirectory(prefix="egit-linux-") as tmp:
        exercise(package, Path(tmp))
    print("EGit Linux desktop integration passed")
