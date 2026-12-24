#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
target=$(rustc -vV | sed -n 's/^host: //p')
case "$target" in
    *-linux-*|*-apple-darwin) ;;
    *) echo "Unsupported Rust host: $target" >&2; exit 1 ;;
esac
cargo fetch --locked
python3 tools/third_party.py
cargo build --workspace --bins --release --locked --target-dir target
name="EGit-$target"
package="dist/$name"
mkdir -p "$package"
for binary in egit egit-gui egit-tui; do
    install -m 755 "target/release/$binary" "$package/$binary"
done
install -m 644 LICENSE dist/THIRD_PARTY_NOTICES.txt README.md docs/build.md docs/native.md "$package/"
case "$target" in
    *-linux-*)
        menu=nautilus.sh
        install -m 755 scripts/egit-desktop "$package/"
        install -m 644 crates/gui/ui/egit.svg docs/linux-install.md "$package/"
        install -d "$package/menu-icons"
        set -- egit-desktop egit.svg linux-install.md
        for icon in Open Changes History Terminal Graph Gui Console Projects Dirty New Head Stage Unstage Blame; do
            install -m 644 "scripts/menu-icons/$icon.svg" "$package/menu-icons/"
            set -- "$@" "menu-icons/$icon.svg"
        done
        ;;
    *-apple-darwin) menu=finder.sh; set -- ;;
esac
install -m 755 "scripts/$menu" "$package/$menu"
archive="dist/$name.tar.gz"
tar -czf "$archive" -C "$package" egit egit-gui egit-tui LICENSE THIRD_PARTY_NOTICES.txt README.md build.md native.md "$menu" "$@"
if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$archive"
else
    shasum -a 256 "$archive"
fi
