#!/usr/bin/env bash
# Compila o motor de IA (llama.cpp / llama-server) para celulares Android (arm64)
# e coloca em android/app/src/main/jniLibs/arm64-v8a/, de onde ele entra no APK.
# Gera duas versões: uma para processadores com i8mm (mais rápida) e outra com dotprod.
# Uso: scripts/compilar-motor-android.sh [pasta do llama.cpp]   (precisa do Android NDK e do CMake do SDK)
set -euo pipefail
LLAMA=${1:-$HOME/Android/llama.cpp}
SDK=${ANDROID_HOME:-$HOME/Android/sdk}
NDK=${NDK:-$(ls -d "$SDK"/ndk/* | sort -V | tail -1)}
CMAKE=${CMAKE:-$(ls -d "$SDK"/cmake/*/bin | sort -V | tail -1)/cmake}
DEST="$(cd "$(dirname "$0")/.." && pwd)/android/app/src/main/jniLibs/arm64-v8a"
mkdir -p "$DEST"
for variante in dotprod i8mm; do
  case $variante in
    dotprod) ARCH="armv8.2-a+dotprod+fp16" ;;
    i8mm)    ARCH="armv8.2-a+dotprod+fp16+i8mm" ;;
  esac
  B="$LLAMA/build-android-$variante"
  "$CMAKE" -S "$LLAMA" -B "$B" -G Ninja \
    -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake" \
    -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-28 -DANDROID_STL=c++_static \
    -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
    -DCMAKE_C_FLAGS="-ffile-prefix-map=$LLAMA=llama.cpp -ffile-prefix-map=$NDK=ndk -ffile-prefix-map=$HOME=/build" \
    -DCMAKE_CXX_FLAGS="-ffile-prefix-map=$LLAMA=llama.cpp -ffile-prefix-map=$NDK=ndk -ffile-prefix-map=$HOME=/build" \
    -DGGML_NATIVE=OFF -DGGML_CPU_ARM_ARCH="$ARCH" -DGGML_OPENMP=OFF -DGGML_LLAMAFILE=ON \
    -DLLAMA_CURL=OFF -DLLAMA_OPENSSL=OFF -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF >/dev/null
  "$CMAKE" --build "$B" --target llama-server -j"$(nproc)"
  "$NDK"/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip -o "$DEST/libllama_$variante.so" "$B/bin/llama-server"
  # não pode sobrar nenhum caminho deste computador dentro do motor
  if strings "$DEST/libllama_$variante.so" | grep -q "$HOME"; then echo "ERRO: caminho local dentro do motor" >&2; exit 1; fi
  echo "ok: $DEST/libllama_$variante.so ($(du -h "$DEST/libllama_$variante.so" | cut -f1))"
done
