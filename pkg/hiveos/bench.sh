#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
# Measures the hash rate for 60 seconds. Stop the miner first (miner stop).
[[ -f config.txt ]] || ./h-config.sh
exec ./node/bin/node client.mjs bench 60 --config config.txt "$@"
