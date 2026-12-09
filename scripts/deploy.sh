#!/usr/bin/env bash
# Deploys every Hearth package to the configured network, in dependency order.
set -euo pipefail
source "$(dirname "$0")/env.sh"

addpkg() {
  local dir=$1 path=$2
  if gnokey query vm/qfile -data "$path" -remote "$GNO_RPC" 2>/dev/null | grep -q '\.gno'; then
    echo "== $path already deployed, skipping"
    return
  fi
  echo "== deploying $path"
  gk maketx addpkg -pkgdir "$ROOT/gno/$dir" -pkgpath "$path" \
    -gas-fee 200000ugnot -gas-wanted 200000000 \
    -chainid "$GNO_CHAIN_ID" -remote "$GNO_RPC" "$HEARTH_KEY"
}

addpkg p/lendmath "$LENDMATH"
addpkg r/oracle   "$ORACLE"
addpkg r/husd     "$HUSD"
addpkg r/hlum     "$HLUM"
addpkg r/pool     "$POOL"
addpkg r/perp     "$PERP"

echo "== publishing initial prices"
"$(dirname "$0")/feeder.sh" once

echo "== done. Pool: $(qeval "$POOL.PoolAddress()")"
