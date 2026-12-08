#!/usr/bin/env sh
set -eu

PROJECT_ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
ANDROID_HOME="${ANDROID_HOME:-$PROJECT_ROOT/.android-sdk}"
ANDROID_SDK_ROOT="$ANDROID_HOME"
TRUSTSTORE="$ANDROID_HOME/java-cacerts"

test -x "$ANDROID_HOME/build-tools/35.0.0/apksigner" || {
  echo "Android SDK is missing. Run: mise exec -- ./scripts/setup-android.sh" >&2
  exit 1
}

printf 'sdk.dir=%s\n' "$ANDROID_HOME" > "$PROJECT_ROOT/android/local.properties"

cd "$PROJECT_ROOT"
pnpm exec cap sync android

cd android
export ANDROID_HOME ANDROID_SDK_ROOT
if [ -f "$TRUSTSTORE" ]; then
  export JAVA_TOOL_OPTIONS="-Djavax.net.ssl.trustStore=$TRUSTSTORE -Djavax.net.ssl.trustStorePassword=changeit ${JAVA_TOOL_OPTIONS:-}"
fi

if command -v mise >/dev/null 2>&1; then
  mise exec -- ./gradlew \
    --init-script maven-mirror.init.gradle \
    assembleDebug
else
  ./gradlew \
    --init-script maven-mirror.init.gradle \
    assembleDebug
fi

APK="$PROJECT_ROOT/android/app/build/outputs/apk/debug/app-debug.apk"
test -f "$APK"
printf '%s\n' "APK created: $APK"
