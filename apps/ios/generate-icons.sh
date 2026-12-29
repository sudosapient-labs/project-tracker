#!/bin/sh
# Makes the iOS app icon and launch logo from this checkout's public/icons.
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)
out="$root/apps/ios/SudoTracker/Assets.xcassets"
icon="$root/public/icons/icon-512.png"

mkdir -p "$out/AppIcon.appiconset" "$out/LaunchLogo.imageset"

# App Store icon: 1024×1024, no alpha. Upscale the 512 launcher icon the Android app uses.
# icon.svg is the same mark; qlmanage thumbnails crop it, so the PNG is the source.
sips -s format png -z 1024 1024 "$icon" --out "$out/AppIcon.appiconset/AppIcon.png" >/dev/null
sips -s format png -z 180 180 "$icon" --out "$out/LaunchLogo.imageset/LaunchLogo@3x.png" >/dev/null
sips -s format png -z 120 120 "$icon" --out "$out/LaunchLogo.imageset/LaunchLogo@2x.png" >/dev/null
sips -s format png -z 60 60 "$icon" --out "$out/LaunchLogo.imageset/LaunchLogo.png" >/dev/null
