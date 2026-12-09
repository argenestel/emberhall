#!/usr/bin/env bash
# End-to-end run of every Hearth entrypoint against a live chain:
#   faucets -> supply (native + GRC20) -> borrow (native + GRC20) -> repay native
#   -> a second account borrows near its limit -> HLUM price drops -> liquidation.
# Needs: the deployer key funded with GNOT. Creates/uses a second key "hearth-demo".
set -euo pipefail
source "$(dirname "$0")/env.sh"
DEMO=${HEARTH_DEMO_KEY:-hearth-demo}

addr_of() { gnokey list | grep -E "^[0-9]+\. $1 " | grep -oE 'g1[0-9a-z]{38}' | head -1; }
step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
ok() { grep -E 'OK!|GAS USED' | tr '\n' ' '; echo; }

if ! gnokey list | grep -qE "^[0-9]+\. $DEMO "; then
  P=$(cat "$HEARTH_PASS_FILE"); printf '%s\n%s\n' "$P" "$P" | gnokey add "$DEMO" -insecure-password-stdin > "$HOME/.config/hearth/$DEMO-key.txt"
  chmod 600 "$HOME/.config/hearth/$DEMO-key.txt"
fi
ME=$(addr_of "$HEARTH_KEY"); DA=$(addr_of "$DEMO")
POOLADDR=$(qeval "$POOL.PoolAddress()" | grep -oE 'g1[0-9a-z]{38}')
echo "deployer=$ME demo=$DA pool=$POOLADDR"

step "prices: GNOT live, HUSD \$1, HLUM \$4"
HLUM_OVERRIDE=4.00 "$(dirname "$0")/feeder.sh" once

step "faucets"
call "$HEARTH_KEY" "$HUSD" Faucet "" | ok || echo "(HUSD faucet cooling down)"
call "$HEARTH_KEY" "$HLUM" Faucet "" | ok || echo "(HLUM faucet cooling down)"

step "deployer supplies 20 GNOT (native, -send)"
call "$HEARTH_KEY" "$POOL" SupplyNative 20000000ugnot | ok
step "deployer supplies 600 HUSD (approve + supply)"
call "$HEARTH_KEY" "$HUSD" Approve "" "$POOLADDR" 600000000 | ok
call "$HEARTH_KEY" "$POOL" Supply "" "$HUSD_KEY" 600000000 | ok
step "deployer supplies 50 HLUM"
call "$HEARTH_KEY" "$HLUM" Approve "" "$POOLADDR" 50000000 | ok
call "$HEARTH_KEY" "$POOL" Supply "" "$HLUM_KEY" 50000000 | ok

step "deployer borrows 2 GNOT (native out) and repays with overpayment (refund)"
call "$HEARTH_KEY" "$POOL" Borrow "" ugnot 2000000 | ok
call "$HEARTH_KEY" "$POOL" RepayNative 3000000ugnot | ok

step "fund demo account with 8 GNOT for gas"
gk maketx send -to "$DA" -send 8000000ugnot -gas-fee 10000ugnot -gas-wanted 2000000 \
  -chainid "$GNO_CHAIN_ID" -remote "$GNO_RPC" "$HEARTH_KEY" | ok

step "demo: HLUM faucet, supply 100 HLUM (\$400), borrow 215 HUSD (limit 55% = \$220)"
call "$DEMO" "$HLUM" Faucet "" | ok || true
call "$DEMO" "$HLUM" Approve "" "$POOLADDR" 100000000 | ok
call "$DEMO" "$POOL" Supply "" "$HLUM_KEY" 100000000 | ok
call "$DEMO" "$POOL" Borrow "" "$HUSD_KEY" 215000000 | ok
qeval "$POOL.AccountJSON(\"$DA\")" | tail -1

step "HLUM drops to \$3.10 -> demo health factor < 1"
HLUM_OVERRIDE=3.10 "$(dirname "$0")/feeder.sh" once
qeval "$POOL.AtRiskJSON(5)" | tail -1

step "deployer liquidates half of demo's HUSD debt, seizing HLUM"
call "$HEARTH_KEY" "$HUSD" Approve "" "$POOLADDR" 120000000 | ok
call "$HEARTH_KEY" "$POOL" Liquidate "" "$DA" "$HUSD_KEY" "$HLUM_KEY" 120000000 | ok
qeval "$POOL.AccountJSON(\"$DA\")" | tail -1

step "price recovers to \$4"
HLUM_OVERRIDE=4.00 "$(dirname "$0")/feeder.sh" once
qeval "$POOL.StatsJSON()" | tail -1
echo; echo "e2e complete"
