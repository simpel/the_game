#!/bin/bash
# The iPhone app as an archive, for the App Store: tools/appArchive.sh <archive> <version> <build>
# Not signed by a certificate. Signing here would make a new development certificate on every CI machine, until Apple's
# limit is reached; the export after it signs with the distribution certificate Apple keeps (app-release.yml). What the
# app may do (App.entitlements) is written into it by hand, since the export carries over what it finds.
set -euo pipefail
archive=$1 version=$2 build=$3
cd "$(dirname "$0")/.."
xcodebuild archive -project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$archive" -derivedDataPath build CODE_SIGNING_ALLOWED=NO \
  MARKETING_VERSION="$version" CURRENT_PROJECT_VERSION="$build"
app="$archive/Products/Applications/App.app"
codesign --force --sign - --entitlements ios/App/App/App.entitlements --generate-entitlement-der "$app"
test "$(plutil -extract CFBundleShortVersionString raw "$app/Info.plist")" = "$version"
test "$(plutil -extract CFBundleVersion raw "$app/Info.plist")" = "$build"
tools/appEntitlements.sh "$app"
