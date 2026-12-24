#!/bin/sh
# Build a local Debian package without root, installing nothing on the build host.
set -eu
cd "$(dirname "$0")/.."
umask 022
target=$(rustc -vV | sed -n 's/^host: //p')
case "$target" in
    *-linux-gnu) ;;
    *) echo "Debian packaging needs native GNU/Linux" >&2; exit 1 ;;
esac
for tool in dpkg dpkg-deb dpkg-shlibdeps desktop-file-validate; do
    command -v "$tool" >/dev/null || { echo "Missing tool: $tool" >&2; exit 1; }
done
case "$*" in
    '') sh scripts/package.sh ;;
    --from-portable) ;;
    *) echo "Usage: sh scripts/linux-deb.sh [--from-portable]" >&2; exit 1 ;;
esac

name=mysoft-egit
version=$(cargo pkgid --locked -p egit-core | sed 's/.*@//')
dpkg --validate-version "$version"
arch=$(dpkg --print-architecture)
package="dist/EGit-$target"
work=$(mktemp -d dist/.egit-deb.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
trap 'exit 1' INT TERM HUP
root="$work/pkg"
bin="$root/usr/bin"
share="$root/usr/share"
menu="$root/usr/lib/$name"
mkdir -p "$bin" "$menu" "$share/doc/$name" "$share/applications" "$work/debian" "$root/DEBIAN"
for program in egit egit-gui egit-tui; do
    install -m 755 "$package/$program" "$bin/$program"
done
install -m 644 "$package/LICENSE" "$share/doc/$name/copyright"
install -m 644 "$package/THIRD_PARTY_NOTICES.txt" "$package/README.md" "$package/build.md" "$package/native.md" docs/linux.md docs/linux-install.md "$share/doc/$name/"
install -Dm 644 crates/gui/icons/icon.png "$share/icons/hicolor/256x256/apps/$name.png"
install -Dm 644 crates/gui/ui/egit.svg "$share/icons/hicolor/scalable/apps/$name.svg"
install -m 755 "$package/nautilus.sh" "$package/egit-desktop" "$menu/"
install -d "$menu/menu-icons"
install -m 644 "$package"/menu-icons/*.svg "$menu/menu-icons/"
ln -s "../lib/$name/egit-desktop" "$bin/egit-desktop"
for program in egit-gui egit-tui; do
    ln -s "../../bin/$program" "$menu/$program"
done

entry() {
    file="$share/applications/$name-$1.desktop"
    cat > "$file" <<EOF
[Desktop Entry]
Type=Application
Name=$2
Comment=Git client for multiple repositories
Comment[ru]=Клиент Git для работы с несколькими репозиториями
Exec=/usr/bin/egit-desktop $1 %f
TryExec=/usr/bin/egit-$1
Icon=$name
Terminal=$3
Categories=Development;RevisionControl;
Keywords=Git;EGit;GitFlow;
EOF
    desktop-file-validate "$file"
}
entry gui EGit false
entry tui "EGit TUI" true

# dpkg-shlibdeps reads Debian's symbols/shlibs metadata for the libraries
# actually linked into the three executables, including the minimum versions.
cat > "$work/debian/control" <<EOF
Source: $name
Section: devel
Priority: optional
Maintainer: LunevNF <15741303+LunevNF@users.noreply.github.com>
Homepage: https://github.com/LunevNF/EGit

Package: $name
Architecture: any
Description: EGit desktop, terminal and command-line clients
EOF
deps=$(cd "$work" && dpkg-shlibdeps -O pkg/usr/bin/egit pkg/usr/bin/egit-gui pkg/usr/bin/egit-tui)
deps=$(printf '%s\n' "$deps" | sed -n 's/^shlibs:Depends=//p')
test -n "$deps"
size=$(du -sk "$root/usr" | cut -f1)
cat > "$root/DEBIAN/control" <<EOF
Package: $name
Version: $version
Section: devel
Priority: optional
Architecture: $arch
Maintainer: LunevNF <15741303+LunevNF@users.noreply.github.com>
Homepage: https://github.com/LunevNF/EGit
Installed-Size: $size
Depends: git (>= 1:2.28), ca-certificates, python3 (>= 3.9), $deps
Conflicts: mysoft-egit-terminal
Replaces: mysoft-egit-terminal
Recommends: x-terminal-emulator, xdg-utils, xdg-desktop-portal-gtk
Description: EGit desktop, terminal and command-line clients
 Browse repositories, inspect changes and manage Git workflows from one
 shared engine. Includes per-user desktop and Nautilus integration.
EOF
deb="dist/$(printf 'egit_%s_%s.deb' "$version" "$arch")"
dpkg-deb --build --root-owner-group "$root" "$work/package.deb"
dpkg-deb --extract "$work/package.deb" "$work/check"
for program in egit egit-gui egit-tui; do
    test -x "$work/check/usr/bin/$program"
    cmp "$package/$program" "$work/check/usr/bin/$program"
done
python3 scripts/test-linux.py "$package" "$work/check"
mv "$work/package.deb" "$deb"
sha256sum "$deb"
sh scripts/terminal-deb.sh "$package" "$version" "$arch"
