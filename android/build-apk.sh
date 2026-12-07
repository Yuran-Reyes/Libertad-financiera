#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "$0")" && pwd)
: "${LF_ANDROID_BUILD_TOOLS:?Ruta a Android SDK Build Tools 35.0.0}"
: "${LF_ANDROID_KEYSTORE:?Ruta al almacén de claves de firma}"
: "${LF_ANDROID_SIGNING_PASSWORD:?Contraseña del almacén de claves de firma}"
: "${LF_ANDROID_OUTPUT:?Ruta de salida del APK}"

gradle=${LF_GRADLE:-gradle}
"$gradle" --project-dir "$root" --no-daemon assembleRelease
"$LF_ANDROID_BUILD_TOOLS/apksigner" sign --ks "$LF_ANDROID_KEYSTORE" --ks-key-alias libertad \
 --ks-pass env:LF_ANDROID_SIGNING_PASSWORD --out "$LF_ANDROID_OUTPUT" "$root/build/outputs/apk/release/LibertadFinanciera-release-unsigned.apk"
"$LF_ANDROID_BUILD_TOOLS/apksigner" verify --verbose "$LF_ANDROID_OUTPUT"
