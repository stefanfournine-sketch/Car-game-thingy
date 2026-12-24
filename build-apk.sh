#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
BUILD_TOOLS="${ANDROID_HOME}/build-tools/35.0.0"
PLATFORM_JAR="${ANDROID_HOME}/platforms/android-35/android.jar"

AAPT2="${BUILD_TOOLS}/aapt2"
D8="${BUILD_TOOLS}/d8"
ZIPALIGN="${BUILD_TOOLS}/zipalign"
APKSIGNER="${BUILD_TOOLS}/apksigner"

BUILD_DIR="${ROOT_DIR}/build"
DIST_DIR="${ROOT_DIR}/dist"
KEYSTORE="${BUILD_DIR}/release.keystore"
KEY_ALIAS="overdrivebay"
KEY_PASS="overdrivebay2026"

rm -rf "${BUILD_DIR}"
mkdir -p "${BUILD_DIR}/res_compiled" "${BUILD_DIR}/gen" "${BUILD_DIR}/classes" "${BUILD_DIR}/dex" "${BUILD_DIR}/assets" "${DIST_DIR}"

echo "==> Syncing web game assets..."
cp -R "${ROOT_DIR}/www" "${BUILD_DIR}/assets/www"

echo "==> Compiling Android resources with aapt2..."
"${AAPT2}" compile --dir "${ROOT_DIR}/android/res" -o "${BUILD_DIR}/res_compiled/resources.zip"

echo "==> Linking resources & assets..."
"${AAPT2}" link \
  -o "${BUILD_DIR}/unsigned.apk" \
  -I "${PLATFORM_JAR}" \
  --manifest "${ROOT_DIR}/android/AndroidManifest.xml" \
  --java "${BUILD_DIR}/gen" \
  -A "${BUILD_DIR}/assets" \
  --min-sdk-version 24 \
  --target-sdk-version 35 \
  --version-code 3 \
  --version-name "1.1.1" \
  "${BUILD_DIR}/res_compiled/resources.zip"

echo "==> Compiling Java sources..."
JAVA_FILES=$(find "${ROOT_DIR}/android/src" "${BUILD_DIR}/gen" -name "*.java")
javac --release 11 -classpath "${PLATFORM_JAR}" -d "${BUILD_DIR}/classes" ${JAVA_FILES}

echo "==> Dexing bytecode with d8..."
CLASS_FILES=$(find "${BUILD_DIR}/classes" -name "*.class")
"${D8}" --min-api 24 --lib "${PLATFORM_JAR}" --output "${BUILD_DIR}/dex" ${CLASS_FILES}

echo "==> Adding classes.dex to APK..."
(cd "${BUILD_DIR}/dex" && zip -q -u "${BUILD_DIR}/unsigned.apk" classes.dex)

echo "==> Aligning APK..."
"${ZIPALIGN}" -p -f 4 "${BUILD_DIR}/unsigned.apk" "${BUILD_DIR}/aligned.apk"

PERSISTED_KS="${HOME}/.overdrivebay-release.keystore"
if [ -f "${PERSISTED_KS}" ]; then
  echo "==> Reusing existing release signing key..."
  cp "${PERSISTED_KS}" "${KEYSTORE}"
else
  echo "==> Generating release signing key..."
  keytool -genkeypair -v \
    -keystore "${KEYSTORE}" \
    -storepass "${KEY_PASS}" \
    -keypass "${KEY_PASS}" \
    -alias "${KEY_ALIAS}" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=Overdrive Bay, OU=Games, O=CarGameThingy, L=Bay, ST=CA, C=US" >/dev/null 2>&1
fi

OUT_APK="${DIST_DIR}/OverdriveBay-v1.1.1.apk"
echo "==> Signing APK..."
"${APKSIGNER}" sign \
  --ks "${KEYSTORE}" \
  --ks-key-alias "${KEY_ALIAS}" \
  --ks-pass "pass:${KEY_PASS}" \
  --key-pass "pass:${KEY_PASS}" \
  --out "${OUT_APK}" \
  "${BUILD_DIR}/aligned.apk"

echo "==> Verifying APK signature..."
"${APKSIGNER}" verify --verbose "${OUT_APK}"

echo "==> Done! Signed APK ready at: ${OUT_APK}"
ls -lh "${OUT_APK}"
