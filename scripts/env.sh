# Shared settings for Hearth scripts. Override any of these from the environment.
: "${HEARTH_KEY:=hearth-deployer}"
: "${HEARTH_NS:=g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf}"
: "${GNO_RPC:=https://rpc.onyx.testnets.gno.land:443}"
: "${GNO_CHAIN_ID:=onyx-1}"
: "${HEARTH_PASS_FILE:=$HOME/.config/hearth/deployer.pass}"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
POOL="gno.land/r/$HEARTH_NS/hearth/pool"
ORACLE="gno.land/r/$HEARTH_NS/hearth/oracle"
HUSD="gno.land/r/$HEARTH_NS/hearth/husd"
HLUM="gno.land/r/$HEARTH_NS/hearth/hlum"
PERP="gno.land/r/$HEARTH_NS/hearth/perp"
LENDMATH="gno.land/p/$HEARTH_NS/lendmath"
HUSD_KEY="$HUSD.HUSD"
HLUM_KEY="$HLUM.HLUM"

# gnokey wrapper: reads the key password from HEARTH_PASS_FILE (if present)
gk() {
  if [[ -f "$HEARTH_PASS_FILE" ]]; then
    gnokey "$@" -insecure-password-stdin < "$HEARTH_PASS_FILE"
  else
    gnokey "$@"
  fi
}

# call <key> <pkgpath> <func> [send] [args...]
call() {
  local key=$1 pkg=$2 fn=$3 send=$4; shift 4
  local args=()
  for a in "$@"; do args+=(-args "$a"); done
  gk maketx call -pkgpath "$pkg" -func "$fn" ${send:+-send "$send"} "${args[@]}" \
    -gas-fee 30000ugnot -gas-wanted 30000000 \
    -chainid "$GNO_CHAIN_ID" -remote "$GNO_RPC" "$key"
}

qeval() { gnokey query vm/qeval -data "$1" -remote "$GNO_RPC"; }
