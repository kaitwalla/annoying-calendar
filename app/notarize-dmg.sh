#!/bin/sh
set -eu
dmg="app/dist/packages/Annoying-Calendar.dmg"
if [ -z "${APPLE_KEYCHAIN_PROFILE:-}" ]; then
  echo "APPLE_KEYCHAIN_PROFILE not set; skipping DMG notarization"
  exit 0
fi
codesign --force --timestamp --sign "Developer ID Application" "$dmg"
xcrun notarytool submit "$dmg" --keychain-profile "$APPLE_KEYCHAIN_PROFILE" --wait
xcrun stapler staple "$dmg"
spctl --assess --type open --context context:primary-signature -v "$dmg"
