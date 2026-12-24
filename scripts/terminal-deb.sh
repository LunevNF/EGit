#!/bin/sh
# Build the alternative CLI + TUI package from the same tested binaries.
set -eu
umask 022
package=$1
version=$2
arch=$3
name=mysoft-egit-terminal
work=$(mktemp -d dist/.egit-terminal.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
trap 'exit 1' INT TERM HUP
root="$work/pkg"
docs="$root/usr/share/doc/$name"
mkdir -p "$root/usr/bin" "$docs" "$work/debian" "$root/DEBIAN"
for program in egit egit-tui; do
    install -m 755 "$package/$program" "$root/usr/bin/$program"
done
install -m 644 "$package/LICENSE" "$docs/copyright"
install -m 644 "$package/THIRD_PARTY_NOTICES.txt" "$package/native.md" docs/linux.md "$docs/"
cat > "$work/debian/control" <<EOF
Source: $name
Section: devel
Priority: optional
Maintainer: LunevNF <15741303+LunevNF@users.noreply.github.com>

Package: $name
Architecture: any
Description: EGit terminal and command-line clients
EOF
deps=$(cd "$work" && dpkg-shlibdeps -O pkg/usr/bin/*)
deps=$(printf '%s\n' "$deps" | sed -n 's/^shlibs:Depends=//p')
test -n "$deps"
case "$deps" in *webkit*|*libgtk*) echo "Unexpected GUI dependency" >&2; exit 1 ;; esac
cat > "$root/DEBIAN/control" <<EOF
Package: $name
Version: $version
Section: devel
Priority: optional
Architecture: $arch
Maintainer: LunevNF <15741303+LunevNF@users.noreply.github.com>
Homepage: https://github.com/LunevNF/EGit
Installed-Size: $(du -sk "$root/usr" | cut -f1)
Depends: git (>= 1:2.28), ca-certificates, $deps
Conflicts: mysoft-egit
Replaces: mysoft-egit
Description: EGit terminal and command-line clients
 Run egit-tui and egit on a server or in a terminal without a desktop.
EOF
deb="dist/egit-terminal_${version}_${arch}.deb"
dpkg-deb --build --root-owner-group "$root" "$work/package.deb"
mv "$work/package.deb" "$deb"
sha256sum "$deb"
