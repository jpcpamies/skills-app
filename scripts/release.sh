#!/bin/bash
# Release build: universal (Apple silicon + Intel) Archivador Skills.app, ad hoc signed,
# packed into dist/Archivador-Skills-<version>.dmg ready to attach to a GitHub Release.
# The disk image opens a Finder window with the app, the Applications folder
# and an arrow: installing is dragging one onto the other.
# Next to it, dist/appcast.xml: the feed an installed app reads to update itself (Sparkle).
# Both files go into the GitHub Release; the app looks for releases/latest/download/appcast.xml.
# Usage: scripts/release.sh            (version is read from src/Info.plist)
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" src/Info.plist)
MIN_OS=$(/usr/libexec/PlistBuddy -c "Print :LSMinimumSystemVersion" src/Info.plist)
# Sparkle compares CFBundleVersion: it must move with every version, so both are kept equal.
if [ "$(/usr/libexec/PlistBuddy -c "Print :CFBundleVersion" src/Info.plist)" != "$VERSION" ]; then
  echo "error: CFBundleVersion must equal CFBundleShortVersionString ($VERSION) in src/Info.plist" >&2
  exit 1
fi
# The staging folder ends in .noindex so Spotlight and Launchpad never list this copy
# as a second Archivador Skills; it is unregistered and deleted once the disk image exists.
APP="dist/stage.noindex/Archivador Skills.app"
DMG="dist/Archivador-Skills-$VERSION.dmg"
LSREGISTER=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
rm -rf dist && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
# Sparkle (updates) is linked from Contents/Frameworks; scripts/sparkle.sh fetches it once.
SPARKLE=$(scripts/sparkle.sh)
for arch in arm64 x86_64; do
  swiftc -swift-version 5 -O -target "$arch-apple-macos$MIN_OS" -F "$SPARKLE" -framework Sparkle \
    -Xlinker -rpath -Xlinker @executable_path/../Frameworks src/main.swift -o "$TMP/ArchivadorSkills-$arch"
done
lipo -create "$TMP/ArchivadorSkills-arm64" "$TMP/ArchivadorSkills-x86_64" -output "$APP/Contents/MacOS/ArchivadorSkills"
cp src/Info.plist "$APP/Contents/"
mkdir "$APP/Contents/Frameworks"
ditto "$SPARKLE/Sparkle.framework" "$APP/Contents/Frameworks/Sparkle.framework"
cp "$SPARKLE/LICENSE" "$APP/Contents/Resources/Sparkle-LICENSE.txt"

cp -R src/web "$APP/Contents/Resources/web"
find "$APP" -name .DS_Store -delete

mkdir "$TMP/AppIcon.iconset"
swiftc -swift-version 5 src/icon.swift -o "$TMP/icon"
"$TMP/icon" "$TMP/AppIcon.iconset"
iconutil -c icns "$TMP/AppIcon.iconset" -o "$APP/Contents/Resources/AppIcon.icns"

# Ad hoc signature: no personal certificate inside the download.
# Without an Apple Developer ID + notarization, Gatekeeper asks the user to approve it once.
# Inside out: Sparkle's helpers, then the framework, then the app (never --deep).
SPK="$APP/Contents/Frameworks/Sparkle.framework/Versions/B"
codesign --force --sign - "$SPK/XPCServices/Installer.xpc"
codesign --force --sign - --preserve-metadata=entitlements "$SPK/XPCServices/Downloader.xpc"
codesign --force --sign - "$SPK/Autoupdate"
codesign --force --sign - "$SPK/Updater.app"
codesign --force --sign - "$APP/Contents/Frameworks/Sparkle.framework"
codesign --force --sign - "$APP"
codesign --verify --strict "$APP"

# Disk image with the drag-to-Applications window (layout in scripts/dmg-settings.py).
# dmgbuild writes the Finder layout itself, so no Finder automation is needed.
VENV=".dmgbuild"
if [ ! -x "$VENV/bin/dmgbuild" ]; then
  python3 -m venv "$VENV"
  "$VENV/bin/pip" install --quiet dmgbuild
fi
# The guide past the first-launch notice travels in the image, next to the app.
cp src/dmg-guide.html "$TMP/Primeros pasos.html"
swiftc -swift-version 5 src/dmg-background.swift -o "$TMP/dmg-background"
"$TMP/dmg-background" "$TMP/bg.png" 1
"$TMP/dmg-background" "$TMP/bg@2x.png" 2
tiffutil -cathidpicheck "$TMP/bg.png" "$TMP/bg@2x.png" -out "$TMP/background.tiff" 2>/dev/null
"$VENV/bin/dmgbuild" -s scripts/dmg-settings.py -D app="$APP" -D guide="$TMP/Primeros pasos.html" -D background="$TMP/background.tiff" "Archivador Skills" "$DMG"

"$LSREGISTER" -u "$PWD/$APP" >/dev/null 2>&1 || true
rm -rf dist/stage.noindex

shasum -a 256 "$DMG" | tee "$DMG.sha256"
echo "Ready: $DMG"

# The feed. The disk image is signed with the EdDSA key kept in this Mac's Keychain (its public
# half is SUPublicEDKey in Info.plist); the first time, macOS asks to let sign_update read it.
SIGNATURE=$("$SPARKLE/bin/sign_update" "$DMG")
python3 scripts/appcast.py "$VERSION" "$MIN_OS" \
  "https://github.com/jpcpamies/archivador-skills/releases/download/v$VERSION/$(basename "$DMG")" "$SIGNATURE" > dist/appcast.xml
echo "Ready: dist/appcast.xml"
