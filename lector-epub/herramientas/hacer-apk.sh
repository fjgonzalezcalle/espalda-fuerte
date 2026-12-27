#!/usr/bin/env bash
# Compila lector.apk sin Android Studio. En Ubuntu 24.04:
#   apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java openjdk-21-jdk
# Uso: CLAVE=ruta/clave.keystore CONTRASENA=... herramientas/hacer-apk.sh salida.apk
# La clave no se guarda en el repositorio. Hay que usar siempre la misma: Android
# solo deja actualizar la aplicación (sin perder los libros) si la firma coincide.
set -euo pipefail
SALIDA=$(realpath -m "${1:?Falta el nombre del APK de salida}")
CLAVE=$(realpath "${CLAVE:?Falta CLAVE}"); export CONTRASENA="${CONTRASENA:?Falta CONTRASENA}"
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
cd "$(dirname "$0")/.."
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/clases" "$T/assets"; cp -r web "$T/assets/web"
aapt2 compile --dir android/res -o "$T/res.zip"
aapt2 link -I "$JAR" --manifest android/AndroidManifest.xml -A "$T/assets" -o "$T/a.apk" "$T/res.zip"
javac -nowarn --release 8 -Xlint:-options -cp "$JAR" -d "$T/clases" android/src/es/lector/*.java
dalvik-exchange --dex --min-sdk-version=26 --output="$T/classes.dex" "$T/clases"
(cd "$T" && zip -qX a.apk classes.dex)
zipalign -f 4 "$T/a.apk" "$T/b.apk"
apksigner sign --ks "$CLAVE" --ks-pass env:CONTRASENA --out "$SALIDA" "$T/b.apk"
apksigner verify --min-sdk-version 26 "$SALIDA"
echo "Hecho: $SALIDA"
