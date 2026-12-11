#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
# Shows the 9 recovery words of the miner wallet. Keep them secret and offline.
exec ./node/bin/node client.mjs words "$@"
