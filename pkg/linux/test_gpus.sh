#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
# Checks every selected GPU against the CPU reference (takes a few seconds).
exec ./node/bin/node client.mjs test "$@"
