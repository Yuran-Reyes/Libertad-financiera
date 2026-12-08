#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "$0")" && pwd)
apk=${1:?Indique el APK base firmado}
base=${2:?Indique la versión del APK base}
version=${3:?Indique la versión del contenido}
output=${4:?Indique el directorio de salida}
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir -p "$output/content-v$version"
bundle="$output/content-v$version/Libertad-Contenido.zip"
python3 - "$apk" "$base" "$version" "$bundle" <<'PY'
import json
import re
import sys
from zipfile import ZIP_DEFLATED, ZipFile

apk, base, version, bundle = sys.argv[1:]
pattern = r'(0|[1-9][0-9]{0,3})(\.(0|[1-9][0-9]{0,3})){2}'
assert all(re.fullmatch(pattern, value) for value in (base, version))
assert tuple(map(int, version.split('.'))) > tuple(map(int, base.split('.')))
with ZipFile(apk) as source, ZipFile(bundle, 'w', ZIP_DEFLATED, compresslevel=9) as target:
    target.writestr('version.json', json.dumps(dict(base=base, version=version)))
    for name in source.namelist():
        if name.startswith('assets/web/') and not name.endswith('/'):
            target.writestr(name.removeprefix('assets/'), source.read(name))
PY
javac -d "$scratch" "$root/tools/SignContent.java" "$root/src/cr/libertadfinanciera/offline/ContentSignature.java"
signature=$(java -cp "$scratch" cr.libertadfinanciera.offline.SignContent "$bundle")
python3 - "$output/android-content-update.json" "$base" "$version" "$signature" <<'PY'
import json
import sys

path, base, version, signature = sys.argv[1:]
with open(path, 'w') as output:
    json.dump(dict(base=base, version=version, signature=signature), output, indent=2)
    output.write('\n')
PY
