#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
# BlunMiner - solo GPU miner for Blokun (BLUN). Settings: config.txt. Stop with Ctrl+C.
chmod +x node/bin/node bin/blun_gpu 2>/dev/null
trap 'exit 0' INT TERM
while true; do
  ./node/bin/node client.mjs mine "$@"
  echo "The miner stopped. Restarting in 15 seconds (Ctrl+C to quit)."
  sleep 15
done
