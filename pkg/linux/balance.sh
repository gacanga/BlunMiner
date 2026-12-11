#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
# Balance of the miner wallet (from the local chain cache).
exec ./node/bin/node client.mjs balance "$@"
