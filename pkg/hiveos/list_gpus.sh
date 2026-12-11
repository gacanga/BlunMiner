#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
# Lists the NVIDIA GPUs (numbers to use with gpus = ... in the flight sheet).
[[ -f config.txt ]] || ./h-config.sh
exec ./node/bin/node client.mjs list --config config.txt "$@"
