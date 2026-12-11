#!/usr/bin/env bash
# BlunMiner - HiveOS stats (sourced by the Hive agent): sets $khs (total kH/s) and $stats (JSON)
BLUN_STATUS=/run/blunminer/status.json
khs=0
stats='{"hs":[],"hs_units":"hs","temp":[],"fan":[],"uptime":0,"ver":"1.0.0","ar":[0,0],"algo":"argon2id","bus_numbers":[]}'
if [[ -f $BLUN_STATUS ]] && (( $(date +%s) - $(stat -c %Y "$BLUN_STATUS") < 90 )); then
  blun_gs="${gpu_stats:-$(cat /run/hive/gpu-stats.json 2>/dev/null)}"
  mapfile -t blun_busids < <(jq -r '.busids[]?' <<< "$blun_gs" 2>/dev/null)
  mapfile -t blun_temps < <(jq -r '.temp[]?' <<< "$blun_gs" 2>/dev/null)
  mapfile -t blun_fans < <(jq -r '.fan[]?' <<< "$blun_gs" 2>/dev/null)
  blun_hs=() blun_t=() blun_f=() blun_bus=()
  while IFS=$'\t' read -r blun_b blun_v; do
    [[ -z $blun_b ]] && continue
    blun_short=${blun_b#*:}; blun_short=${blun_short,,}          # 0000:06:00.0 -> 06:00.0
    blun_tt=0; blun_ff=0
    for blun_i in "${!blun_busids[@]}"; do
      if [[ ${blun_busids[$blun_i],,} == "$blun_short" ]]; then blun_tt=${blun_temps[$blun_i]:-0}; blun_ff=${blun_fans[$blun_i]:-0}; fi
    done
    blun_hs+=("$blun_v"); blun_t+=("$blun_tt"); blun_f+=("$blun_ff"); blun_bus+=("$((16#${blun_short%%:*}))")
  done < <(jq -r '.devices[]? | [.bus, (.hs | floor)] | @tsv' "$BLUN_STATUS" 2>/dev/null)
  khs=$(jq -r '((.hs // 0) / 1000)' "$BLUN_STATUS" 2>/dev/null)
  [[ -z $khs || $khs == null ]] && khs=0
  blun_join() { local IFS=,; echo "[$*]"; }
  stats=$(jq -nc \
    --argjson hs "$(blun_join "${blun_hs[@]}")" \
    --argjson temp "$(blun_join "${blun_t[@]}")" \
    --argjson fan "$(blun_join "${blun_f[@]}")" \
    --argjson bus "$(blun_join "${blun_bus[@]}")" \
    --argjson up "$(jq -r '.uptime // 0' "$BLUN_STATUS")" \
    --argjson acc "$(jq -r '.ours.onMainChain // 0' "$BLUN_STATUS")" \
    --argjson sub "$(jq -r '.ours.submitted // 0' "$BLUN_STATUS")" \
    '{hs: $hs, hs_units: "hs", temp: $temp, fan: $fan, uptime: $up, ver: "1.0.0", ar: [$acc, ($sub - $acc)], algo: "argon2id", bus_numbers: $bus}')
fi
[[ -z $stats ]] && stats='{"hs":[],"hs_units":"hs","temp":[],"fan":[],"uptime":0,"ver":"1.0.0","ar":[0,0],"algo":"argon2id","bus_numbers":[]}'
