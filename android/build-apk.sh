#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "$0")/.." && pwd)
: "${LF_ANDROID_PLATFORM:?Ruta a Android SDK Platform 35}"
: "${LF_ANDROID_BUILD_TOOLS:?Ruta a Android SDK Build Tools 35.0.0}"
: "${LF_ANDROID_KEYSTORE:?Ruta al almacén de claves de firma}"
: "${LF_ANDROID_SIGNING_PASSWORD:?Contraseña del almacén de claves de firma}"
: "${LF_ANDROID_OUTPUT:?Ruta de salida del APK}"

jar="$LF_ANDROID_PLATFORM/android.jar"
tools="$LF_ANDROID_BUILD_TOOLS"
build=$(mktemp -d)
trap 'rm -rf -- "$build"' EXIT
mkdir -p "$build/assets/web" "$build/classes" "$build/dex"
for file in index.html interface.css balance.js dashboard.js recovery.js statements.js bac-statement.js manifest.webmanifest icon.svg; do
 cp "$root/$file" "$build/assets/web/"
done

"$tools/aapt2" compile --dir "$root/android/res" -o "$build/resources.zip"
"$tools/aapt2" link -I "$jar" --manifest "$root/android/AndroidManifest.xml" -A "$build/assets"  -o "$build/unsigned.apk" "$build/resources.zip"
source="$root/android/src/cr/libertadfinanciera/offline/MainActivity.java"
if [[ -n ${LF_ANDROID_ECJ:-} ]]; then
 java -jar "$LF_ANDROID_ECJ" -source 8 -target 8 -bootclasspath "$jar" -d "$build/classes" "$source"
else
 javac -source 8 -target 8 -bootclasspath "$jar" -d "$build/classes" "$source"
fi
(cd "$build/classes" && zip -qr "$build/classes.jar" .)
"$tools/d8" --lib "$jar" --min-api 26 --output "$build/dex" "$build/classes.jar"
(cd "$build/dex" && zip -q "$build/unsigned.apk" classes.dex)
"$tools/zipalign" -f 4 "$build/unsigned.apk" "$build/aligned.apk"
"$tools/apksigner" sign --ks "$LF_ANDROID_KEYSTORE" --ks-key-alias libertad  --ks-pass env:LF_ANDROID_SIGNING_PASSWORD --out "$LF_ANDROID_OUTPUT" "$build/aligned.apk"
"$tools/apksigner" verify --verbose "$LF_ANDROID_OUTPUT"
