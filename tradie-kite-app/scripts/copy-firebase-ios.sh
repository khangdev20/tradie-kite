#!/bin/sh
set -eu

source_file="${FIREBASE_PLIST_PATH:-$SRCROOT/TradieMate/GoogleService-Info.plist}"
destination="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/GoogleService-Info.plist"
if [ ! -f "$source_file" ]; then
  # Don't keep a previous environment's Firebase project on an incremental build.
  rm -f "$destination"
  if [ -n "${FIREBASE_PLIST_PATH:-}" ]; then
    echo 'error: FIREBASE_PLIST_PATH does not point to a readable file.' >&2
    exit 1
  fi
  echo 'warning: Push disabled. Firebase configuration is absent.'
  exit 0
fi

for key in GOOGLE_APP_ID GCM_SENDER_ID API_KEY PROJECT_ID BUNDLE_ID; do
  value=$(plutil -extract "$key" raw -o - "$source_file") || exit 1
  if [ -z "$value" ] || { [ "$key" = BUNDLE_ID ] && [ "$value" != "$PRODUCT_BUNDLE_IDENTIFIER" ]; }; then
    echo "error: Incorrect Firebase $key for this target." >&2
    exit 1
  fi
done
install -m 0644 "$source_file" "$destination"
