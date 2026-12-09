# Hearth: lend and borrow on gno.land

![Hearth](web/public/art/hero-night.webp)

Hearth is an over-collateralized money market written in Gno. Supply GNOT or GRC20 tokens to earn interest, borrow other assets against them, and liquidate accounts whose health factor falls below 1.00. Every rate, price and position lives in a Gno realm, and the realm renders its own dashboard in gnoweb.

Built for the Gnome Tavern hackathon. Testnet software; not affiliated with gno.land.

| | |
|---|---|
| Network | gno.land testnet `onyx-1` (`https://rpc.onyx.testnets.gno.land:443`) |
| Pool realm | [`gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/pool`](https://onyx.testnets.gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/pool) |
| Oracle realm | [`…/hearth/oracle`](https://onyx.testnets.gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/oracle) |
| Test tokens | [`…/hearth/husd`](https://onyx.testnets.gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/husd), [`…/hearth/hlum`](https://onyx.testnets.gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/hlum) |
| Math package | [`gno.land/p/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/lendmath`](https://onyx.testnets.gno.land/p/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/lendmath) |

**Status (2026-12-09):** all five packages are deployed and live on `onyx-1`. `scripts/e2e.sh` has run against the testnet, covering:

- faucets
- native and GRC20 supply
- native borrow and repay with refund
- a second account borrowing near its limit
- an HLUM price drop to $3.10, which pushed that account to HF 0.94
- a liquidation that brought it back to HF 1.16

You can see the results on the pool's gnoweb page.

## What you can do

- **Supply** GNOT (native `ugnot`) or any GRC20 listed in the pool. You receive pool shares that grow as borrowers pay interest.
- **Borrow** any listed asset against everything you supplied, up to each asset's collateral factor.
- **Repay** at any time; GNOT overpayments are refunded in the same transaction.
- **Withdraw** whatever your health allows (the app computes the exact maximum).
- **Liquidate** unhealthy accounts from the Watchtower: repay up to 50% of one debt and receive the borrower's collateral plus that market's bonus.
- **Read everything in gnoweb**: the pool renders markets, totals, the at-risk list, recent activity, and per-account pages (`…/hearth/pool:account/<g1…>`).

## How it works

```
                 ┌───────────────────────────── web app (React + Adena) ─────────────────────────────┐
                 │  reads: vm/qeval MarketsJSON / AccountJSON / AtRiskJSON / ActivityJSON              │
                 │  writes: one tx = [Approve on token realm] + [Supply|Repay|Liquidate on pool]       │
                 └──────────────────────────────────────────┬──────────────────────────────────────────┘
                                                            │
  p/…/lendmath  ◄── imports ──  r/…/hearth/pool  ── reads ──►  r/…/hearth/oracle  ◄── feeder.sh (CoinGecko + HLUM walk)
  (pure math)                       │      ▲
                                    │      └─ grc20reg lookup ─►  r/…/hearth/husd, r/…/hearth/hlum (any GRC20 in grc20reg)
                                    └─ banker ─► native ugnot
```

### Packages

| Path | What it is |
|---|---|
| `gno/p/lendmath` | Stateless math any realm can import: 128-bit `MulDiv`/`MulDivUp`, a kinked rate model, index accrual, share/asset conversion, USD valuation, health factor, and liquidation seize math. |
| `gno/r/pool` | The money market. Markets for native GNOT and any GRC20 found in `gno.land/r/nt/grc20reg/v0`. JSON read API, gnoweb `Render`, admin risk controls. |
| `gno/r/oracle` | Permissioned price feed: admin plus delegated feeders publish USD prices (8 decimals). Keeps a 48-point history per asset for charts. |
| `gno/r/husd`, `gno/r/hlum` | Testnet GRC20s with an hourly `Faucet`. HUSD is pinned at $1. HLUM moves, so liquidations can be demonstrated. |

### Interest and accounting

- **Rates.** Each market has a kinked model. The borrow rate is `base + slope1·u/kink` up to the kink, then rises steeply by `slope2` above it. Suppliers earn `borrowRate · u · (1 − reserveFactor)`.
- **Borrows** are stored in index units. A per-second borrow index compounds on every interaction, so a debt grows without touching each account.
- **Supply** is tracked as shares of `cash + borrows − reserves`. Virtual offsets (+1 share, +1 asset) protect the first deposit.
- **Cash is tracked internally**, so tokens sent to the pool without a deposit can't inflate the exchange rate.
- **Health factor** is `Σ(collateral value × liquidation threshold) / Σ(debt value)`. Borrowing and withdrawing are checked against the stricter collateral factor.

### Default markets

| Asset | Collateral factor | Liq. threshold | Liq. bonus | Reserve factor | Rate model (base / slope1 / slope2 / kink) |
|---|---:|---:|---:|---:|---|
| GNOT | 70% | 78% | 7% | 10% | 1% / 6% / 120% / 75% |
| HUSD | 80% | 86% | 4% | 10% | 0% / 8% / 100% / 85% |
| HLUM | 55% | 65% | 10% | 20% | 2% / 15% / 200% / 65% |

### Safety notes

- **Native GNOT entrypoints** (`SupplyNative`, `RepayNative`, `RepayNativeFor`, `LiquidateNative`) call `runtime.AssertOriginCall()`. They also credit only ugnot that actually arrived in the pool's bank balance beyond its tracked cash. This stops a realm in the middle from claiming coins that were sent to itself; see `gno/r/pool/filetests/native_mitm_filetest.gno`.
- **GRC20 movements** use `Approve` + `RealmTeller().TransferFrom`, which is the allowance-gated path the grc20 package recommends for foreign realms.
- **Failed solvency checks** in `Withdraw` and `Borrow` roll back their own writes before aborting.
- **Liquidation incentives.** `validateRisk` requires `liquidationThreshold × (1 + bonus) < 100%`, so a liquidation can't take more collateral than the debt is worth while the account is above water.
- **Stale prices.** Borrows, withdrawals and liquidations refuse oracle prices older than `MaxPriceAge` (3 days on testnet).
- **Admin controls** (deployer key): list markets, set risk parameters, rate models and caps, pause new supply/borrow (repay, withdraw and liquidation keep working), and withdraw reserves.

Known limitations (it's a hackathon build):

- The oracle is a trusted feed, not a decentralized one.
- Bad debt is not socialized.
- Every supplied asset counts as collateral; there's no per-asset toggle.
- Read endpoints iterate all accounts, which is fine at testnet scale.

## Use it

### Web app

```bash
cd web
pnpm install
pnpm dev            # http://localhost:5173, talks to onyx-1
```

Install [Adena](https://adena.app). Get testnet GNOT at [faucet.gno.land](https://faucet.gno.land), then use the app's **Faucet** tab for HUSD and HLUM.

### From the command line (gnokey)

```bash
R=https://rpc.onyx.testnets.gno.land:443; C=onyx-1
POOL=gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/pool
HUSD=gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/husd
POOLADDR=$(gnokey query vm/qeval -data "$POOL.PoolAddress()" -remote $R | grep -o 'g1[0-9a-z]*')

# supply 5 GNOT
gnokey maketx call -pkgpath $POOL -func SupplyNative -send 5000000ugnot \
  -gas-fee 30000ugnot -gas-wanted 30000000 -chainid $C -remote $R mykey

# get HUSD, approve, supply 100
gnokey maketx call -pkgpath $HUSD -func Faucet -gas-fee 10000ugnot -gas-wanted 10000000 -chainid $C -remote $R mykey
gnokey maketx call -pkgpath $HUSD -func Approve -args $POOLADDR -args 100000000 \
  -gas-fee 10000ugnot -gas-wanted 10000000 -chainid $C -remote $R mykey
gnokey maketx call -pkgpath $POOL -func Supply -args $HUSD.HUSD -args 100000000 \
  -gas-fee 30000ugnot -gas-wanted 30000000 -chainid $C -remote $R mykey

# borrow 1 GNOT, check your position
gnokey maketx call -pkgpath $POOL -func Borrow -args ugnot -args 1000000 \
  -gas-fee 30000ugnot -gas-wanted 30000000 -chainid $C -remote $R mykey
gnokey query vm/qeval -data "$POOL.AccountJSON(\"$(gnokey list | grep -o 'g1[0-9a-z]*' | head -1)\")" -remote $R
```

### From another realm

```go
import (
    "gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/pool"
    "gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/husd"
)

func OpenVault(cur realm, amount int64) {
    husd.Approve(cross(cur), pool.PoolAddress(), amount)
    pool.Supply(cross(cur), husd.RegistryKey, amount)   // the calling realm is the account
    pool.Borrow(cross(cur), "ugnot", amount/100)
}
```

Or use the math alone with `import "gno.land/p/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/lendmath"`.

## Develop

Requirements: Go 1.25+, the `gno`, `gnokey` and `gnodev` binaries from [gnolang/gno](https://github.com/gnolang/gno), Node 22 and pnpm.

```bash
# unit tests + filetests (lendmath math, full pool lifecycle incl. interest and liquidation,
# admin controls, MITM protection for native coins)
cd gno && gno test ./...

# local chain with every Hearth package preloaded, gnoweb on :8888
gnodev local -deploy-key g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf \
  -add-account g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf=100000000000ugnot

# end-to-end on any chain: faucets, native + GRC20 supply/borrow/repay,
# a second account borrowing near its limit, price drop, liquidation
GNO_RPC=http://127.0.0.1:26657 GNO_CHAIN_ID=dev scripts/e2e.sh

# point the web app at the local chain
cd web && VITE_RPC=http://127.0.0.1:26657 VITE_CHAIN_ID=dev VITE_GNOWEB=http://127.0.0.1:8888 pnpm dev
```

Keep prices fresh: borrows, withdrawals and liquidations refuse prices older than `MaxPriceAge` (3 days). On testnet, run the feeder continuously, for example `FEED_INTERVAL=1800 scripts/feeder.sh`.

Deploying under a different namespace: replace `g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf` in `gno/**/gnomod.toml`, the realm sources (admin address and import paths), `web/src/config.ts` and `scripts/env.sh`. Then run `scripts/deploy.sh` and keep `scripts/feeder.sh` running.

## Repository layout

```
gno/            Gno packages (gnowork.toml workspace)
  p/lendmath/     pure math + tests
  r/pool/         money market + tests + filetests
  r/oracle/       price feed
  r/husd, r/hlum/ testnet tokens
web/            React + Vite app (Adena wallet, direct RPC reads)
scripts/        deploy.sh, feeder.sh, e2e.sh
```

## Credits

- Illustrations are original art made with OpenAI image generation (via Codex) for this project.
- Typefaces: Instrument Sans and Instrument Serif (SIL Open Font License).
- Icons: Lucide.

## License

MIT
