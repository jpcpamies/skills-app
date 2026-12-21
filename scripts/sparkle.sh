#!/bin/bash
# Fetches Sparkle (the framework behind «Buscar actualizaciones…») into vendor/Sparkle, once.
# The version and the SHA-256 of its official release archive are pinned here; the binary
# itself is never committed. Called by scripts/build.sh and scripts/release.sh.
# Usage: scripts/sparkle.sh            prints the folder that holds Sparkle.framework and bin/
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=2.11.0
SHA256=34940e60a4f8a0b1c3bcbb8a6ecc15a0708b55d0b667e9a3bfc732df354bb89e
DIR="vendor/Sparkle"

if [ "$(cat "$DIR/VERSION" 2>/dev/null)" != "$VERSION" ]; then
  TMP=$(mktemp -d)
  trap 'rm -rf "$TMP"' EXIT
  curl -fsSL -o "$TMP/sparkle.tar.xz" "https://github.com/sparkle-project/Sparkle/releases/download/$VERSION/Sparkle-$VERSION.tar.xz"
  echo "$SHA256  $TMP/sparkle.tar.xz" | shasum -a 256 -c - >/dev/null
  rm -rf "$DIR" && mkdir -p "$DIR"
  tar -xJf "$TMP/sparkle.tar.xz" -C "$DIR" ./Sparkle.framework ./bin ./LICENSE
  echo "$VERSION" > "$DIR/VERSION"
fi
echo "$DIR"
