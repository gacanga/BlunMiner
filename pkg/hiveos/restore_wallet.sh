#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
# Replaces the miner wallet by one restored from 9 recovery words.
[[ -f config.txt ]] || ./h-config.sh
exec ./node/bin/node client.mjs restore --config config.txt "$@"
