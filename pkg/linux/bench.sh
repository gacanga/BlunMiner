#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
# Measures the hash rate of the selected GPUs for 60 seconds. Stop the miner first.
exec ./node/bin/node client.mjs bench 60 "$@"
