#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
# Lists the NVIDIA GPUs (numbers to use in config.txt, gpus = ...).
exec ./node/bin/node client.mjs list "$@"
