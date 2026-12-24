#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export DEPS=${DEPS:-../deps}
export BT=${BT:-$DEPS/android-15}
input=${1:-../upload/S-Dub-2.0.0.apk}
echo "f185bb3f857dca02825f298dc481615b628936b8ec720cf0fed427e544b13f83  $input" | sha256sum -c -
"$BT/apksigner" verify "$input"
bash compile.sh
FRAMEWORK_DIR=${FRAMEWORK_DIR:-"$PWD/out/framework"}
mkdir -p "$FRAMEWORK_DIR"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
java -jar "$DEPS/apktool.jar" d -p "$FRAMEWORK_DIR" "$input" -o "$tmp/base"
python3 apply.py "$tmp/base"
java -jar "$DEPS/apktool.jar" b -p "$FRAMEWORK_DIR" "$tmp/base" -o "$tmp/unsigned.apk"
aligned=out/aligned.apk
signed=out/S-Dub-2.2.8.apk
if [[ "${SDUB_TEST:-0}" == 1 ]]; then
  aligned=out/aligned-test.apk
  signed=out/S-Dub-2.2.8-TEST.apk
fi
"$BT/zipalign" -f -P 16 4 "$tmp/unsigned.apk" "$aligned"
if [[ -n "${SDUB_STORE:-}" ]]; then
  "$BT/apksigner" sign --ks "$SDUB_STORE" --ks-pass env:SDUB_PASS --out "$signed" "$aligned"
  "$BT/apksigner" verify --verbose --print-certs "$signed"
  "$BT/zipalign" -c -P 16 4 "$signed"
  "$BT/aapt" dump badging "$signed" | grep -E '^package:|^sdkVersion|^targetSdkVersion|^launchable-activity'
fi
