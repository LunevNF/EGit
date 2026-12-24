#!/bin/sh
# Run after scripts/package.sh on the matching native macOS runner.
set -eu
fail() { printf '%s\n' "$*" >&2; exit 1; }
[ "$(uname -s)" = Darwin ] || fail 'A macOS runner is required'
cd "$(dirname "$0")/.."
target=$(rustc -vV | sed -n 's/^host: //p')
case "$target" in
    aarch64-apple-darwin) arch=arm64 ;;
    x86_64-apple-darwin) arch=x86_64 ;;
    *) fail "Unsupported Rust host: $target" ;;
esac
src="dist/EGit-$target"
for binary in egit egit-gui egit-tui; do
    [ -x "$src/$binary" ] || fail "Run sh scripts/package.sh first ($binary is missing)"
    lipo "$src/$binary" -verify_arch "$arch"
done
version=$(plutil -extract version raw -o - crates/gui/tauri.conf.json)
printf '%s\n' "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || fail 'Expected a numeric major.minor.patch version'
app_id=${EGIT_MAC_APP_IDENTITY:-}
pkg_id=${EGIT_MAC_INSTALLER_IDENTITY:-}
profile=${EGIT_MAC_NOTARY_PROFILE:-}
if [ -n "$app_id$pkg_id$profile" ]; then
    case "$app_id" in "Developer ID Application: "?*) ;; *) fail 'Set EGIT_MAC_APP_IDENTITY to a Developer ID Application identity' ;; esac
    case "$pkg_id" in "Developer ID Installer: "?*) ;; *) fail 'Set EGIT_MAC_INSTALLER_IDENTITY to a Developer ID Installer identity' ;; esac
fi

mkdir -p .work
work=$(mktemp -d "$PWD/.work/macos.XXXXXXXX")
app="$work/Applications/EGit.app"
bin="$app/Contents/MacOS"
resources="$app/Contents/Resources"
mkdir -p "$bin" "$resources"
for binary in egit egit-gui egit-tui; do
    install -m 755 "$src/$binary" "$bin/$binary"
done
install -m 644 "$src/LICENSE" "$src/README.md" "$src/native.md" "$src/build.md" docs/installer.md "$resources/"
sed 's|\$bin/egit-|$bin/../MacOS/egit-|g' "$src/finder.sh" > "$resources/finder.sh"
chmod 755 "$resources/finder.sh"
sh -n "$resources/finder.sh"
install -m 644 crates/gui/icons/icon.icns "$resources/EGit.icns"
cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>EGit</string>
  <key>CFBundleIdentifier</key><string>dev.mysoft.egit</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>egit-gui</string>
  <key>CFBundleIconFile</key><string>EGit.icns</string>
  <key>CFBundleShortVersionString</key><string>$version</string>
  <key>CFBundleVersion</key><string>$version</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAppleEventsUsageDescription</key><string>Открыть текущий проект EGit в Терминале по вашей команде.</string>
</dict></plist>
PLIST
plutil -lint "$app/Contents/Info.plist"
cat > "$work/entitlements.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>com.apple.security.automation.apple-events</key><true/>
</dict></plist>
PLIST
pkg="EGit-$version-$target.pkg"
set -- --root "$work/Applications" --install-location /Applications --identifier dev.mysoft.egit.pkg --version "$version" --ownership recommended
if [ -n "$app_id" ]; then
    for binary in egit egit-tui; do
        codesign --force --options runtime --timestamp --sign "$app_id" "$bin/$binary"
    done
    codesign --force --options runtime --timestamp --entitlements "$work/entitlements.plist" --sign "$app_id" "$app"
    codesign --verify --deep --strict --verbose=2 "$app"
    set -- "$@" --sign "$pkg_id" --timestamp
else
    echo 'Preview without Developer ID signing or notarization' >&2
fi
pkgbuild "$@" "$work/$pkg"
pkgutil --payload-files "$work/$pkg" > "$work/files"
for binary in egit egit-gui egit-tui; do
    grep -Eq "^([.]/)?EGit[.]app/Contents/MacOS/$binary$" "$work/files" || fail "Missing $binary in package"
done
if [ -n "$pkg_id" ]; then pkgutil --check-signature "$work/$pkg"; fi
if [ -n "$profile" ]; then
    xcrun notarytool submit "$work/$pkg" --keychain-profile "$profile" --wait --output-format json > "$work/notary.json"
    [ "$(plutil -extract status raw -o - "$work/notary.json")" = Accepted ] || fail "Notarization failed. Inspect $work/notary.json"
    xcrun stapler staple "$work/$pkg"
    xcrun stapler validate "$work/$pkg"
    spctl --assess --type install --verbose "$work/$pkg"
fi
# Avoid overlaying a new bundle on stale resources or following a symlink.
if [ -e dist/EGit.app ] || [ -L dist/EGit.app ]; then
    [ -d dist/EGit.app ] && [ ! -L dist/EGit.app ] || fail 'Unexpected dist/EGit.app'
    [ "$(plutil -extract CFBundleIdentifier raw -o - dist/EGit.app/Contents/Info.plist)" = dev.mysoft.egit ] || fail 'Unexpected bundle ID'
    mv dist/EGit.app "$work/previous.app"
fi
mv "$app" dist/EGit.app
mv "$work/$pkg" "dist/$pkg"
shasum -a 256 "dist/$pkg"
