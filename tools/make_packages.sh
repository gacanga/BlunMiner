#!/usr/bin/env bash
# make_packages.sh - builds the BlunMiner release archives in dist/:
#   BlunMiner-<v>-windows.zip, BlunMiner-<v>-linux.tar.gz, blunminer-<v>.tar.gz (HiveOS),
#   BlunMiner-<v>-source.tar.gz, SHA256SUMS.txt
# Needs: build/blun_gpu and build/blun_gpu.exe (zig builds), the Blokun repo at BLOKUN_REPO (commit a8c50dc),
#        the official Node.js archives in NODE_DIR (checked against SHASUMS256.txt).
set -euo pipefail
V=1.0.2
NODEV=v24.14.1
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BLOKUN_REPO="${BLOKUN_REPO:?set BLOKUN_REPO}"
NODE_DIR="${NODE_DIR:?set NODE_DIR}"
DIST="$ROOT/dist"
STAGE="$ROOT/stage"
rm -rf "$DIST" "$STAGE"; mkdir -p "$DIST" "$STAGE"

(cd "$NODE_DIR" && grep -E "node-$NODEV-(win-x64.zip|linux-x64.tar.xz)\$" SHASUMS256.txt | sha256sum -c -)
[ "$(git -C "$BLOKUN_REPO" rev-parse --short=7 HEAD)" = "a8c50dc" ] || { echo "Blokun repo is not at a8c50dc"; exit 1; }

common() {   # $1 = package dir, $2 = config/eol flavour
  local d="$1"
  mkdir -p "$d/bin" "$d/blokun/src/core" "$d/blokun/src/transport" "$d/blokun/src/vendor"
  cp "$ROOT/client.mjs" "$d/"
  cp "$ROOT/pkg/common/README.md" "$ROOT/pkg/common/README.fr.md" "$ROOT/pkg/common/LICENSE" "$ROOT/pkg/common/NOTICE" "$ROOT/pkg/common/THIRD_PARTY_NOTICES.md" "$d/"
  for f in address block bytes chain hash keys params seed store tx verify-pool wots; do
    git -C "$BLOKUN_REPO" show "HEAD:src/core/$f.js" > "$d/blokun/src/core/$f.js"
  done
  for f in nostr sync-evidence; do git -C "$BLOKUN_REPO" show "HEAD:src/transport/$f.js" > "$d/blokun/src/transport/$f.js"; done
  cp "$ROOT/blokun-patch/src/transport/nostr.js" "$d/blokun/src/transport/nostr.js"   # BlunMiner sync fix (1.0.2)
  for f in noble-argon2.js noble-schnorr.js LICENSE-noble.txt; do git -C "$BLOKUN_REPO" show "HEAD:src/vendor/$f" > "$d/blokun/src/vendor/$f"; done
  for f in LICENSE THIRD_PARTY_NOTICES.md package.json; do git -C "$BLOKUN_REPO" show "HEAD:$f" > "$d/blokun/$f"; done
  printf '%s\n' "Blokun chain code from https://github.com/lumenluz/blokun commit a8c50dc (subset)." "src/transport/nostr.js is patched by BlunMiner 1.0.2 (first-sync fix, see CHANGELOG.md); every other file is unmodified." > "$d/blokun/SOURCE.txt"
}

# ---------------- Windows
W="$STAGE/BlunMiner-$V-windows"
common "$W"
cp "$ROOT/build/blun_gpu.exe" "$W/bin/"
cp "$ROOT"/pkg/windows/*.bat "$ROOT/pkg/windows/config.txt" "$W/"
mkdir -p "$W/node" "$STAGE/nodewin"
unzip -q "$NODE_DIR/node-$NODEV-win-x64.zip" "node-$NODEV-win-x64/node.exe" "node-$NODEV-win-x64/LICENSE" -d "$STAGE/nodewin"
cp "$STAGE/nodewin/node-$NODEV-win-x64/node.exe" "$STAGE/nodewin/node-$NODEV-win-x64/LICENSE" "$W/node/"
sed -i 's/$/\r/' "$W/README.md" "$W/README.fr.md" "$W/NOTICE" "$W/THIRD_PARTY_NOTICES.md" "$W/LICENSE"
(cd "$STAGE" && zip -qr -9 "$DIST/BlunMiner-$V-windows.zip" "BlunMiner-$V-windows")

# ---------------- Linux
L="$STAGE/BlunMiner-$V-linux"
common "$L"
cp "$ROOT/build/blun_gpu" "$L/bin/"
cp "$ROOT"/pkg/linux/*.sh "$ROOT/pkg/common/config.txt" "$L/"
mkdir -p "$L/node/bin" "$STAGE/nodelin"
tar xJf "$NODE_DIR/node-$NODEV-linux-x64.tar.xz" -C "$STAGE/nodelin" "node-$NODEV-linux-x64/bin/node" "node-$NODEV-linux-x64/LICENSE"
cp "$STAGE/nodelin/node-$NODEV-linux-x64/bin/node" "$L/node/bin/"
cp "$STAGE/nodelin/node-$NODEV-linux-x64/LICENSE" "$L/node/"
chmod 755 "$L"/*.sh "$L/bin/blun_gpu" "$L/node/bin/node"
tar -C "$STAGE" --owner=0 --group=0 -czf "$DIST/BlunMiner-$V-linux.tar.gz" "BlunMiner-$V-linux"

# ---------------- HiveOS (custom miner: archive blunminer-<v>.tar.gz containing blunminer/)
H="$STAGE/blunminer"
common "$H"
cp "$ROOT/build/blun_gpu" "$H/bin/"
cp "$ROOT"/pkg/hiveos/* "$H/"
mkdir -p "$H/node/bin"
cp "$L/node/bin/node" "$H/node/bin/"
cp "$L/node/LICENSE" "$H/node/"
chmod 755 "$H"/*.sh "$H/bin/blun_gpu" "$H/node/bin/node"
tar -C "$STAGE" --owner=0 --group=0 -czf "$DIST/blunminer-$V.tar.gz" "blunminer"

# ---------------- source
S="$STAGE/BlunMiner-$V-source"
mkdir -p "$S"
cp -r "$ROOT/src" "$ROOT/tools" "$ROOT/pkg" "$ROOT/blokun-patch" "$ROOT/client.mjs" "$ROOT/CHANGELOG.md" "$S/"
rm -f "$S/src/blun_kernels_gen.h"
printf '%s\n' build/ dist/ stage/ src/blun_kernels_gen.h node_modules/ > "$S/.gitignore"
cp "$ROOT/pkg/common/README.md" "$ROOT/pkg/common/README.fr.md" "$ROOT/pkg/common/LICENSE" "$ROOT/pkg/common/NOTICE" "$ROOT/pkg/common/THIRD_PARTY_NOTICES.md" "$S/"
cat > "$S/BUILD.md" <<'EOF'
# Building BlunMiner

1. Kernels: `pip install nvidia-cuda-nvrtc-cu12==12.9.86` then `python3 tools/build_kernels.py`
   (writes `src/blun_kernels_gen.h`: cubins sm_50..sm_120 + PTX compute_50).
2. Engine (`pip install ziglang`):
   - Linux:   `python3 -m ziglang c++ -target x86_64-linux-gnu.2.17 -O2 -std=c++17 -Isrc src/blun_host.cpp -o build/blun_gpu -lpthread -ldl`
   - Windows: `python3 -m ziglang c++ -target x86_64-windows-gnu -O2 -std=c++17 -Isrc src/blun_host.cpp -o build/blun_gpu.exe`
   No CUDA toolkit is needed: the engine loads the CUDA driver (nvcuda.dll / libcuda.so.1) at run time.
3. Packages: `BLOKUN_REPO=<clone of lumenluz/blokun at a8c50dc> NODE_DIR=<folder with node-v24.14.1 archives + SHASUMS256.txt> tools/make_packages.sh`
EOF
tar -C "$STAGE" --owner=0 --group=0 -czf "$DIST/BlunMiner-$V-source.tar.gz" "BlunMiner-$V-source"

(cd "$DIST" && sha256sum BlunMiner-$V-windows.zip BlunMiner-$V-linux.tar.gz blunminer-$V.tar.gz BlunMiner-$V-source.tar.gz > SHA256SUMS.txt
 cd "$STAGE" && sha256sum "BlunMiner-$V-windows/bin/blun_gpu.exe" "BlunMiner-$V-linux/bin/blun_gpu" >> "$DIST/SHA256SUMS.txt")
ls -la "$DIST"
cat "$DIST/SHA256SUMS.txt"
