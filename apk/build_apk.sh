#!/bin/bash
# 极限运动模拟器 XTREME（SnowRush v3）— 极简安卓打包（aapt + javac/ecj + d8 + zipalign + apksigner，不需要 Gradle）
# 用法：
#   cp ../dist/index.html assets/index.html
#   ANDROID_HOME=/path/to/android-sdk ./build_apk.sh
# 可选环境变量：ANDROID_BUILD_TOOLS / ANDROID_JAR / VERSION_NAME / VERSION_CODE
set -e
cd "$(dirname "$0")"

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/home/user/android-sdk}}"
BT="${ANDROID_BUILD_TOOLS:-$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)}"
AJ="${ANDROID_JAR:-$(ls "$SDK"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1)}"
VERNAME="${VERSION_NAME:-3.0.0}"
VERCODE="${VERSION_CODE:-15}"
OUT="../dist/极限运动模拟器-XTREME-v${VERNAME}-build${VERCODE}.apk"

[ -x "$BT/aapt" ] || { echo "找不到 aapt，请设置 ANDROID_HOME 或 ANDROID_BUILD_TOOLS（当前：$BT）"; exit 1; }
[ -f "$AJ" ]      || { echo "找不到 android.jar，请设置 ANDROID_JAR（当前：$AJ）"; exit 1; }
[ -f assets/index.html ] || { echo "缺少 assets/index.html，先执行：cp ../dist/index.html assets/index.html"; exit 1; }

rm -rf build && mkdir -p build/classes build/dex build/gen ../dist

# 1) 打资源与清单 -> base.apk（同时生成 R.java）
"$BT/aapt" package -f -m -M AndroidManifest.xml -S res -A assets -I "$AJ" -J build/gen -F build/base.apk

# 2) 编译 Java（优先 javac，没有就用 apk/tools/ecj.jar）
if command -v javac >/dev/null 2>&1; then
  javac -encoding UTF-8 -nowarn -cp "$AJ" -d build/classes src/com/snowrush/game/MainActivity.java
elif [ -f tools/ecj.jar ]; then
  java -jar tools/ecj.jar -source 8 -target 8 -encoding UTF-8 -nowarn -cp "$AJ" -d build/classes src/com/snowrush/game/MainActivity.java
else
  echo "需要 JDK（javac）或 apk/tools/ecj.jar 之一来编译 Java"; exit 1
fi

# 3) 转 dex
"$BT/d8" --release --lib "$AJ" --output build/dex build/classes/com/snowrush/game/*.class

# 4) classes.dex 塞进 apk
( cd build/dex && zip -q ../base.apk classes.dex )

# 5) 对齐 + 签名（调试签名缺失时自动生成，仅供自测安装）
"$BT/zipalign" -f -p 4 build/base.apk build/aligned.apk
[ -f debug.keystore ] || keytool -genkeypair -keystore debug.keystore -alias snowrush -keyalg RSA -keysize 2048 \
  -validity 10000 -storepass snowrush123 -keypass snowrush123 -dname "CN=SnowRush, O=IndieDev, C=CN" >/dev/null 2>&1
"$BT/apksigner" sign --ks debug.keystore --ks-pass pass:snowrush123 --key-pass pass:snowrush123 \
  --ks-key-alias snowrush --out "$OUT" build/aligned.apk
"$BT/apksigner" verify --print-certs "$OUT" | head -6
ls -la "$OUT"
