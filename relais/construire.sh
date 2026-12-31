#!/bin/bash
# Compile le relais (Mac Apple et Intel) et produit relais/Peremption.app.zip.
set -euo pipefail
cd "$(dirname "$0")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
app="$tmp/Peremption.app"
mkdir -p "$app/Contents/MacOS"
cp Info.plist "$app/Contents/"
for arch in arm64 x86_64; do
  swiftc -O -target "$arch-apple-macos15.0" main.swift -o "$tmp/$arch"
done
lipo -create "$tmp/arm64" "$tmp/x86_64" -output "$app/Contents/MacOS/corbeille"
strip -S "$app/Contents/MacOS/corbeille"
codesign --force --sign - "$app"
rm -f Peremption.app.zip
ditto -c -k --norsrc --keepParent "$app" Peremption.app.zip
shasum -a 256 Peremption.app.zip
