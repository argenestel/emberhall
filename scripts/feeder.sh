#!/usr/bin/env bash
# Publishes prices to the Hearth oracle.
#   feeder.sh once      push one update and exit
#   feeder.sh           loop forever (every FEED_INTERVAL seconds, default 600)
# GNOT/USD comes from CoinGecko when available (falls back to FALLBACK_GNOT),
# HUSD is pinned at $1, and HLUM does a bounded random walk around $4 so that
# health factors move on testnet.
set -euo pipefail
source "$(dirname "$0")/env.sh"
: "${FEED_INTERVAL:=600}"
: "${FALLBACK_GNOT:=0.04}"
STATE="$HOME/.config/hearth/hlum.price"

to8() { python3 -c "import sys; print(int(round(float(sys.argv[1])*1e8)))" "$1"; }

gnot_usd() {
  local p
  p=$(curl -fsS -m 10 'https://api.coingecko.com/api/v3/simple/price?ids=gno-land&vs_currencies=usd' 2>/dev/null \
      | python3 -c 'import json,sys; print(json.load(sys.stdin)["gno-land"]["usd"])' 2>/dev/null || true)
  echo "${p:-$FALLBACK_GNOT}"
}

hlum_usd() {
  local last
  last=$(cat "$STATE" 2>/dev/null || echo 4.0)
  python3 - "$last" <<'PY'
import random, sys
p = float(sys.argv[1])
# mean-reverting walk: +-4% steps pulled back toward $4
p = p * (1 + random.uniform(-0.04, 0.04)) + (4.0 - p) * 0.05
print(f"{max(0.5, min(12.0, p)):.4f}")
PY
}

push() {
  local g h
  g=$(gnot_usd); h=${HLUM_OVERRIDE:-$(hlum_usd)}
  echo "$h" > "$STATE"
  echo "$(date -u +%FT%TZ) GNOT=\$$g HUSD=\$1 HLUM=\$$h"
  call "$HEARTH_KEY" "$ORACLE" SetPrices "" "ugnot=$(to8 "$g"),$HUSD_KEY=100000000,$HLUM_KEY=$(to8 "$h")" | tail -3
}

if [[ "${1:-}" == "once" ]]; then push; exit 0; fi
while true; do push || echo "push failed, retrying next round"; sleep "$FEED_INTERVAL"; done
