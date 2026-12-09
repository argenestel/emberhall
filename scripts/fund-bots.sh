#!/usr/bin/env bash
# One-time setup for the bot server: registers the feeder with the oracle,
# sends gas money to each bot, mints test HUSD and seeds the perp vault.
#   ./fund-bots.sh <feeder> <keeper> <bot> [bot...]
set -euo pipefail
source "$(dirname "$0")/env.sh"
feeder=$1 keeper=$2; shift 2
: "${BOT_GNOT:=4000000}" "${FEEDER_GNOT:=9000000}" "${KEEPER_GNOT:=2000000}"
: "${BOT_HUSD:=25000000000}" "${VAULT_HUSD:=150000000000}"

send() {
  gk maketx send -to "$1" -send "$2ugnot" -gas-fee 2000ugnot -gas-wanted 2000000 \
    -chainid "$GNO_CHAIN_ID" -remote "$GNO_RPC" "$HEARTH_KEY" | grep -E 'OK|rror'
}

echo "== oracle feeder $feeder"; call "$HEARTH_KEY" "$ORACLE" AddFeeder "" "$feeder" | grep -E 'OK|rror'
echo "== gas money"; send "$feeder" "$FEEDER_GNOT"; send "$keeper" "$KEEPER_GNOT"
for b in "$@"; do
  send "$b" "$BOT_GNOT"
  echo "== mint HUSD to $b"; call "$HEARTH_KEY" "$HUSD" Mint "" "$b" "$BOT_HUSD" | grep -E 'OK|rror'
done
me=$(gnokey list | awk -v k="$HEARTH_KEY" '$2==k {for(i=1;i<=NF;i++) if($i=="addr:") print $(i+1)}' | tr -d ,)
perp=$(qeval "$PERP.PerpAddress()" | grep -o 'g1[0-9a-z]*' | head -1)
echo "== seed vault with $VAULT_HUSD from $me"
call "$HEARTH_KEY" "$HUSD" Mint "" "$me" "$VAULT_HUSD" | grep -E 'OK|rror'
call "$HEARTH_KEY" "$HUSD" Approve "" "$perp" "$VAULT_HUSD" | grep -E 'OK|rror'
call "$HEARTH_KEY" "$PERP" DepositLiquidity "" "$VAULT_HUSD" | grep -E 'OK|rror'
qeval "$PERP.VaultJSON(\"$me\")"
