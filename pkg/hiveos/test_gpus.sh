#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
# Checks every selected GPU against the CPU reference. Stop the miner first (miner stop).
[[ -f config.txt ]] || ./h-config.sh
exec ./node/bin/node client.mjs test --config config.txt "$@"
