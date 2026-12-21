#!/bin/bash
# Development build: compiles Archivador Skills.app for this Mac and installs it in /Applications.
# For a downloadable build, use scripts/release.sh.
# Usage: scripts/build.sh [--no-install]
set -euo pipefail
cd "$(dirname "$0")/.."

APP="build/Archivador Skills.app"
rm -rf build && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

swiftc -swift-version 5 -O src/main.swift -o "$APP/Contents/MacOS/ArchivadorSkills"
cp src/Info.plist "$APP/Contents/"

# The whole interface is a local web app shown in a WKWebView.
cp -R src/web "$APP/Contents/Resources/web"
# What this build is made of: an app that is open reads it to bring itself up to date without closing.
WEB_SUM=$(find src/web -type f ! -name .DS_Store | LC_ALL=C sort | xargs shasum | shasum | cut -c1-16)
BIN_SUM=$(shasum src/main.swift src/Info.plist | shasum | cut -c1-16)
printf '{"web":"%s","bin":"%s"}\n' "$WEB_SUM" "$BIN_SUM" > "$APP/Contents/Resources/build.json"
find "$APP" -name .DS_Store -delete

# Icon (provisional; Jordi's icon style: white tile, lilac→blue shape, glass details; see icon.swift)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir "$TMP/AppIcon.iconset"
swiftc -swift-version 5 src/icon.swift -o "$TMP/icon"
"$TMP/icon" "$TMP/AppIcon.iconset"
iconutil -c icns "$TMP/AppIcon.iconset" -o "$APP/Contents/Resources/AppIcon.icns"

# Sign with the local self-signed identity (login keychain) so the signature's
# designated requirement stays the same across rebuilds, and macOS keeps the
# permission to read the Documents folder. Falls back to ad hoc.
IDENTITY="Jordi Local Code Signing"
if security find-identity -p codesigning | grep -q "\"$IDENTITY\""; then
  codesign --force --sign "$IDENTITY" "$APP"
else
  echo "warning: '$IDENTITY' not found, signing ad-hoc" >&2
  codesign --force --sign - "$APP"
fi
codesign --verify --strict "$APP"

if [ "${1:-}" = "--no-install" ]; then
  echo "Built: $APP"
  exit 0
fi
rm -rf "/Applications/Archivador Skills.app"
cp -R "$APP" /Applications/
touch "/Applications/Archivador Skills.app"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "/Applications/Archivador Skills.app"
echo "Installed: /Applications/Archivador Skills.app"
