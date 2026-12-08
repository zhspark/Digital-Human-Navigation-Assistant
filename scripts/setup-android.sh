#!/usr/bin/env sh
set -eu

ANDROID_HOME="${ANDROID_HOME:-$(pwd)/.android-sdk}"
ANDROID_SDK_ROOT="$ANDROID_HOME"
COMMAND_LINE_TOOLS_VERSION="11076708"
TOOLS_ZIP="/tmp/android-command-line-tools.zip"
TRUSTSTORE="$ANDROID_HOME/java-cacerts"

mkdir -p "$ANDROID_HOME/cmdline-tools"

if [ -f /etc/ssl/certs/cloudflare-containers-ca.pem ]; then
  if [ ! -f "$TRUSTSTORE" ]; then
    cp "$JAVA_HOME/lib/security/cacerts" "$TRUSTSTORE"
    keytool -importcert -noprompt \
      -alias cloudflare-containers-ca \
      -file /etc/ssl/certs/cloudflare-containers-ca.pem \
      -keystore "$TRUSTSTORE" \
      -storepass changeit
  fi
  export JAVA_TOOL_OPTIONS="-Djavax.net.ssl.trustStore=$TRUSTSTORE -Djavax.net.ssl.trustStorePassword=changeit ${JAVA_TOOL_OPTIONS:-}"
fi

if [ ! -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]; then
  curl -fL \
    "https://dl.google.com/android/repository/commandlinetools-linux-${COMMAND_LINE_TOOLS_VERSION}_latest.zip" \
    -o "$TOOLS_ZIP"
  rm -rf "$ANDROID_HOME/cmdline-tools/latest" "$ANDROID_HOME/cmdline-tools/cmdline-tools"
  unzip -q "$TOOLS_ZIP" -d "$ANDROID_HOME/cmdline-tools"
  mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
fi

SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"

yes | "$SDKMANAGER" --licenses >/dev/null || true
"$SDKMANAGER" \
  "platform-tools" \
  "platforms;android-35" \
  "build-tools;34.0.0" \
  "build-tools;35.0.0"

printf '%s\n' "Android SDK is ready at $ANDROID_HOME"
printf '%s\n' "Run 'mise exec -- sdkmanager --list_installed' to inspect installed packages."
