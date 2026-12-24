#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
target=$(rustc -vV | sed -n 's/^host: //p')
case "$target" in
    *-linux-*|*-apple-darwin) ;;
    *) echo "Unsupported Rust host: $target" >&2; exit 1 ;;
esac
cargo build --workspace --bins --release --locked --target-dir target
name="EGit-$target"
package="dist/$name"
mkdir -p "$package"
for binary in egit egit-gui egit-tui; do
    install -m 755 "target/release/$binary" "$package/$binary"
done
install -m 644 LICENSE README.md docs/build.md docs/native.md "$package/"
case "$target" in
    *-linux-*) menu=nautilus.sh ;;
    *-apple-darwin) menu=finder.sh ;;
esac
install -m 755 "scripts/$menu" "$package/$menu"
archive="dist/$name.tar.gz"
tar -czf "$archive" -C "$package" egit egit-gui egit-tui LICENSE README.md build.md native.md "$menu"
if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$archive"
else
    shasum -a 256 "$archive"
fi
