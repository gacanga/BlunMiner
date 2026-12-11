#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
# Shows the 9 recovery words of the miner wallet (/hive-config/blunminer). Keep them secret.
[[ -f config.txt ]] || ./h-config.sh
exec ./node/bin/node client.mjs words --config config.txt "$@"
