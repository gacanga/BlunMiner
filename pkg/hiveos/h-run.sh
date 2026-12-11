#!/usr/bin/env bash
# BlunMiner - started by HiveOS (inside the miner screen session)
cd "$(dirname "$(readlink -f "$0")")" || exit 1
. ./h-manifest.conf
mkdir -p /hive-config/blunminer /run/blunminer "$(dirname "$CUSTOM_LOG_BASENAME")" data
chmod +x node/bin/node bin/blun_gpu *.sh 2>/dev/null
[[ -f $CUSTOM_CONFIG_FILENAME ]] || ./h-config.sh
exec ./node/bin/node client.mjs mine --config "$CUSTOM_CONFIG_FILENAME"
