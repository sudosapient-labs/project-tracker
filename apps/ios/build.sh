#!/bin/sh
# Builds the iOS app for the simulator, or an archive for a signed device build.
#   apps/ios/build.sh                  simulator, production host
#   apps/ios/build.sh --host HOST      simulator, another host (no scheme: HTTPS)
#   apps/ios/build.sh --archive        device archive; needs DEVELOPMENT_TEAM
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)
ios="$root/apps/ios"
host=""
archive=0
scheme_name=SudoTracker
dest="platform=iOS Simulator,name=iPhone 18 Pro"

while [ $# -gt 0 ]; do
  case "$1" in
    --host) host=$2; shift 2 ;;
    --archive) archive=1; shift ;;
    --destination) dest=$2; shift 2 ;;
    *) echo "usage: apps/ios/build.sh [--host HOST] [--archive] [--destination DEST]" >&2; exit 2 ;;
  esac
done

origin="https://tracker.sudosapient.dev"
bundle="dev.sudosapient.app"
name="Sudo Tracker"
if [ -n "$host" ]; then
  case "$host" in
    http://*|https://*) origin=$host ;;
    127.0.0.1*|localhost*) origin="http://$host" ;;
    *) origin="https://$host" ;;
  esac
  bundle="dev.sudosapient.app.test"
  name="Sudo Tracker (test)"
fi

"$ios/generate-icons.sh"
(cd "$ios" && xcodegen generate)

mkdir -p "$ios/out"
derived="$ios/out/DerivedData"
# Quoted so a display name with spaces stays one xcodebuild argument.
set -- "TRACKER_ORIGIN=$origin" "PRODUCT_BUNDLE_IDENTIFIER=$bundle" "TRACKER_DISPLAY_NAME=$name"

if [ "$archive" -eq 1 ]; then
  if [ -z "${DEVELOPMENT_TEAM:-}" ]; then
    echo "DEVELOPMENT_TEAM is required for a device archive (your Apple Developer Team ID)." >&2
    exit 1
  fi
  xcodebuild -project "$ios/SudoTracker.xcodeproj" -scheme "$scheme_name" \
    -destination "generic/platform=iOS" -archivePath "$ios/out/SudoTracker.xcarchive" \
    -derivedDataPath "$derived" DEVELOPMENT_TEAM="$DEVELOPMENT_TEAM" \
    "$@" archive
  echo "Archive: $ios/out/SudoTracker.xcarchive"
  echo "For https://tracker.sudosapient.dev/.well-known/apple-app-site-association, set:"
  echo "  IOS_BUNDLE_ID=$bundle"
  echo "  IOS_TEAM_ID=$DEVELOPMENT_TEAM"
  exit 0
fi

xcodebuild -project "$ios/SudoTracker.xcodeproj" -scheme "$scheme_name" \
  -destination "$dest" -derivedDataPath "$derived" -configuration Debug \
  CODE_SIGNING_ALLOWED=NO "$@" build

app=$(find "$derived/Build/Products/Debug-iphonesimulator" -name 'Sudo Tracker.app' -o -name 'SudoTracker.app' | head -n 1)
echo "Built $app"
echo "Host $origin  bundle $bundle  name $name"
