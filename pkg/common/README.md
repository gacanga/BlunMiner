# BlunMiner — GPU miner for Blokun (BLUN)

*Version française : [README.fr.md](README.fr.md).*

BlunMiner is a **solo** miner for [Blokun](https://blokun.org) (BLUN) on **NVIDIA** GPUs.
It contains a headless Blokun node (the official chain code, github.com/lumenluz/blokun) that syncs
through the Blokun Nostr relays: no pool, no port to open, **0 % fee**. Every block, ours included,
goes through exactly the same validation as in the official app.

- Algorithm: Argon2id, 4 MiB, t = 1, p = 1 (Blokun proof of work). 50 BLUN per block, one block every ~10 min.
- One GPU engine for every card, no CUDA toolkit needed: only the NVIDIA driver.
- Windows 10/11 x64, Linux x64 (glibc 2.28+), HiveOS.

Downloads: https://github.com/gacanga/BlunMiner/releases/latest

| Package | File |
|---|---|
| Windows | `BlunMiner-1.0.2-windows.zip` |
| Linux | `BlunMiner-1.0.2-linux.tar.gz` |
| HiveOS (custom miner) | `blunminer-1.0.2.tar.gz` |

## Supported GPUs

| Generation | Examples | Kernels |
|---|---|---|
| Blackwell | RTX 5090, 5080, 5070 Ti, 5070, 5060 | sm_120 |
| Ada Lovelace | RTX 4090, 4080, 4070, 4060 | sm_89 |
| Hopper | H100 | sm_90 |
| Ampere | RTX 3090, 3080, 3070, 3060, A100 | sm_86 / sm_80 |
| Turing | RTX 2080, 2070, 2060, GTX 1660, 1650 | sm_75 |
| Volta | Titan V, V100 | sm_70 |
| Pascal | GTX 1080 Ti, 1080, 1070, 1060, P104-100, P106-100 | sm_61 |
| Maxwell | GTX 980, 970, 960 (untested) | sm_50 |

Other NVIDIA GPUs use the PTX compiled on the fly by the driver. AMD and Intel GPUs are not supported.

- NVIDIA driver 525 or newer (570 or newer for RTX 50xx).
- Memory: 4 MB per lane (hash in flight). Lanes are chosen automatically (SM count × 64, limited by
  free memory); 2 GB is enough to start.
- Measured: about 37 kH/s on a P104-100 (GTX 1070 class). Argon2 is memory bound: a memory overclock
  helps more than a core overclock.

## Quick start

### Windows
1. Unzip `BlunMiner-1.0.2-windows.zip` (for example to `C:\BlunMiner`).
2. Optional: run `test_gpus.bat` (checks the cards in a few seconds).
3. Start `blunminer.bat`. The miner wallet is created on the first start.
4. **Run `show_words.bat` and write the 9 words down on paper.** Without them the mined BLUN are lost.

### Linux
```
tar xzf BlunMiner-1.0.2-linux.tar.gz
cd BlunMiner-1.0.2-linux
./test_gpus.sh      # optional
./blunminer.sh      # mining (Ctrl+C to stop)
./words.sh          # the 9 recovery words: write them down
```

### HiveOS
1. Flight sheet: *Coin* = BLUN (create it), *Wallet* = any name (not used), *Pool* = "Configure in miner",
   *Miner* = **Custom**, then *Setup Miner Config*:
   - *Installation URL*: `https://github.com/gacanga/BlunMiner/releases/download/v1.0.2/blunminer-1.0.2.tar.gz`
   - *Miner name*: filled from the URL (`blunminer`)
   - *Hash algorithm*: `argon2id`
   - *Wallet and worker template* / *Pool URL*: any value (solo mining over Nostr)
   - *Extra config arguments* (optional), one setting per line: `gpus = 0,1` / `lanes = 1024`
2. Apply the flight sheet. The wallet is created in `/hive-config/blunminer` (kept across updates).
3. **In the HiveOS shell run `/hive/miners/custom/blunminer/words.sh` and write the 9 words down.**

Hash rate, temperatures, fans and blocks (A = blocks on the main chain, R = orphaned blocks) show in the
HiveOS dashboard.

## The miner wallet (important)

Blokun uses post-quantum W-OTS+ signatures: **an address can sign only once**. That is why the miner keeps
its own wallet and pays every block reward to a **new address** (index 0, 1, 2…), skipping any address that
already received coins.

- You cannot mine to a fixed address of the app with BlunMiner, on purpose.
- To spend: restore the 9 words in the official Blokun app (blokun.org), then send **all the BLUN in one
  payment** to your main wallet. Do not use the miner words as an everyday receiving wallet.
- Block rewards can be spent after 100 confirmations (about 17 hours).
- `wallet/wallet.json` (HiveOS: `/hive-config/blunminer/wallet.json`) holds the wallet key **unencrypted**:
  never share it, protect the machine.
- `restore_wallet.bat` / `restore_wallet.sh` replaces the miner wallet with one restored from 9 words
  (the old one is kept as `wallet.json.bak-<date>`).
- `balance.bat` / `balance.sh` shows the balance from the local copy of the chain.

## Settings (`config.txt`)

| Key | Default | Meaning |
|---|---|---|
| `gpus` | `all` | GPUs to use, nvidia-smi numbers: `0,1,3` |
| `lanes` | `auto` | hashes in flight per GPU (4 MB each) |
| `wpb` | `2` | warps per CUDA block (1 to 4) |
| `engine-args` | — | engine options, e.g. `--chunk 512 --prio lo` to share a GPU with another miner |
| `wallet-dir`, `data-dir`, `log-dir` | `wallet`, `data`, `logs` | folders |

The same options exist on the command line (`--gpus 0,1`) and as environment variables (`BLUN_GPUS=0,1`).
`bench.bat` / `bench.sh` measures the hash rate for 60 s (stop the miner first).

## Files
- `logs/blunminer.log`: log; `logs/found.log`: blocks found.
- `data/status.json`: status (hash rate per GPU, height, network) rewritten every 10 s.
- `data/blocks/`: local copy of the chain (can be deleted, it syncs again).

## FAQ
- **No block?** This is solo mining: one block every 10 minutes for the whole network. Your share of the
  network is shown in the log every minute.
- **The antivirus blocks `blun_gpu.exe`?** Unsigned executable: compare its hash with `SHA256SUMS.txt`
  from the release and add an exception if needed.
- **`libcuda.so.1 not found` / `nvcuda.dll not found`**: the NVIDIA driver is not installed.
- **0 H/s for a few minutes after start, `waiting for sync` in the log?** Normal since 1.0.1: the miner only
  mines once its chain reaches the height announced by the relays, and pauses if it falls more than 3 blocks
  behind. Check that `chain synced: height X` matches the other Blokun nodes.
- **Huge "% of the network" and a height below the rest of the network?** You are mining a private side
  branch (possible with 1.0.0 when the download stalled at start): those blocks will not count. Update to
  1.0.2 and restart: it moves back to the real chain by itself (deleting `data/blocks/` is optional).
- **Height stuck during the first sync with 1.0.1 (e.g. at 130 or 216)?** Fixed in 1.0.2: a long side branch
  published on the relays and the relays' 500-event limit could stop the download for good. Update to 1.0.2.

## Building
See [BUILD.md](BUILD.md): NVRTC compiles the kernels, Zig builds the engine for Windows and Linux, and
`tools/make_packages.sh` makes the archives.

## Licence / credits
BlunMiner: Apache License 2.0 (`LICENSE`, `NOTICE`). Bundled in the packages: Blokun chain code (MIT,
lumenluz/blokun commit a8c50dc), noble cryptography (MIT, Paul Miller), Node.js runtime (MIT and others,
see `node/LICENSE`). Details in `THIRD_PARTY_NOTICES.md`.
