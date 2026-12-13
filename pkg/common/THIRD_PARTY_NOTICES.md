# Third-party notices

BlunMiner itself is licensed under the Apache License 2.0 (`LICENSE`, `NOTICE`).
The packages also contain the following components, unmodified unless stated:

| Component | Where | Licence |
|---|---|---|
| Blokun chain code (`src/core/*`, `src/transport/nostr.js`, `src/transport/sync-evidence.js`), github.com/lumenluz/blokun, commit a8c50dc; `src/transport/nostr.js` modified by BlunMiner 1.0.2 (first-sync fix) — © 2026 Contribuidores do Blokun | `blokun/` | MIT (`blokun/LICENSE`, `blokun/THIRD_PARTY_NOTICES.md`) |
| noble-curves / noble-hashes (Schnorr, SHA-256, Argon2id in JavaScript), bundled by Blokun — © Paul Miller | `blokun/src/vendor/` | MIT (`blokun/src/vendor/LICENSE-noble.txt`) |
| Node.js runtime v24.14.1 (official build from nodejs.org, SHA-256 checked) | `node/` | MIT and others (`node/LICENSE`) |
| LLVM libc++ / libc++abi / libunwind, statically linked into `blun_gpu` / `blun_gpu.exe` (built with Zig 0.17) | `bin/` | Apache-2.0 with LLVM exceptions |
| MinGW-w64 runtime, statically linked into `blun_gpu.exe` | `bin/` | ZPL / public domain / permissive (MinGW-w64 COPYING) |

The GPU kernels are compiled with NVIDIA NVRTC (CUDA 12.9) and loaded through the NVIDIA driver at run
time; no NVIDIA library is redistributed.  The CUDA driver (`nvcuda.dll` / `libcuda.so.1`) comes with
the NVIDIA display driver installed on your machine.
