# Emberhall: perps and lending on gno.land

![Emberhall](web/public/shots/01-landing.jpg)

**Demo video (1:40):** https://youtu.be/q47XAwvPmCg

Emberhall is a perpetual futures exchange and an over-collateralized money market, both written in Gno.

- **Perps:** go long or short on GNOT (the main market), BTC, ETH and HLUM with up to 25x, using isolated HUSD margin, against a shared liquidity vault. Take-profit and stop-loss orders, skew-based funding, and liquidations that anyone can run.
- **Lending:** supply GNOT or GRC20 tokens to earn interest, borrow against them, and liquidate accounts whose health factor falls below 1.00.

Every rate, price and position lives in a Gno realm, and each realm renders its own dashboard in gnoweb. A bot server keeps the testnet market alive: it publishes real prices to the oracle, runs a keeper, and trades with four bots.

The realm paths below contain `hearth`, the project's working name when it was first deployed. Realm paths can't be renamed, so the on-chain token names ("Hearth Test Dollar", "Hearth Lumen") and the realms' gnoweb titles keep it too.

Built for the Gnome Tavern hackathon. Testnet software; not affiliated with gno.land.

| | |
|---|---|
| Live app | [emberhall-zeta.vercel.app](https://emberhall-zeta.vercel.app) |
| Network | gno.land testnet `onyx-1` (`https://rpc.onyx.testnets.gno.land:443`) |
| Perp realm | [`gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/perp`](https://onyx.testnets.gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/perp) |
| Lending realm | [`gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/pool`](https://onyx.testnets.gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/pool) |
| Oracle realm | [`…/hearth/oracle`](https://onyx.testnets.gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/oracle) |
| Test tokens | [`…/hearth/husd`](https://onyx.testnets.gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/husd), [`…/hearth/hlum`](https://onyx.testnets.gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/hlum) |
| Math package | [`gno.land/p/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/lendmath`](https://onyx.testnets.gno.land/p/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/lendmath) |

**Status (2026-12-09):** all six packages are deployed and live on `onyx-1`, the perp vault holds 150,000 HUSD, and the bots in `bots/` are trading. Earlier, `scripts/e2e.sh` ran the lending flow against the testnet, covering:

- faucets
- native and GRC20 supply
- native borrow and repay with refund
- a second account borrowing near its limit
- an HLUM price drop to $3.10, which pushed that account to HF 0.94
- a liquidation that brought it back to HF 1.16

You can see the results on the pool's gnoweb page.

## Screens

| | |
|---|---|
| ![Landing](web/public/shots/01-landing.jpg) **Landing.** The newest on-chain fills float over the painted hero as frosted cards. | ![Markets](web/public/shots/02-board.jpg) **Markets.** GNOT first, then BTC, ETH and HLUM perps with oracle prices, 48-hour charts, open interest and funding. |
| ![Trade terminal](web/public/shots/04-trade-btc.jpg) **Trade terminal, opening on GNOT.** Index candles (CoinGecko for GNOT, Coinbase for BTC and ETH) under the on-chain mark price, Emberhall fills marked on the chart, the fill tape, and the order ticket with live liquidation price. | ![Positions](web/public/shots/05-live-trade.jpg) **Positions and fills.** Every open position on Emberhall with its liquidation price and live PnL, next to the fill tape. |
| ![Leverage explainer](web/public/shots/03-explainer.jpg) **Leverage explainer.** Drag the slider; the liquidation line moves over the last five days of Bitcoin. | ![Vault](web/public/shots/06-vault.jpg) **Liquidity vault.** The counterparty to every trade: NAV, fees, locked collateral and net exposure per market. |
| ![Lend and borrow](web/public/shots/07-lend.jpg) **Lend and borrow.** Supply and borrow rates, utilization and pool activity. | ![Liquidations](web/public/shots/08-liquidations.jpg) **Liquidations.** Positions closest to their liquidation price and borrowers by health factor; anyone can liquidate. |
| ![Leaderboard](web/public/shots/09-leaderboard.jpg) **Leaderboard.** Traders ranked by realized profit after fees and funding. | ![gnoweb](web/public/shots/10-gnoweb-perp.jpg) **gnoweb.** The perp realm renders its own dashboard on chain. |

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

## Perpetual futures

`r/perp` lists five markets priced by the Emberhall oracle:

| Market | Max leverage | Maintenance margin | Fee per side | Spread | Max funding per day |
|---|---:|---:|---:|---:|---:|
| BTC-PERP | 25x | 1.00% | 0.06% | 0.02% | 0.60% |
| ETH-PERP | 25x | 1.00% | 0.06% | 0.02% | 0.60% |
| SOL-PERP | paused | | | | (retired: not a gno.land asset) |
| GNOT-PERP | 10x | 2.50% | 0.10% | 0.05% | 1.00% |
| HLUM-PERP | 10x | 2.50% | 0.10% | 0.08% | 1.00% |

- **Positions** use isolated HUSD margin. They open and close at the oracle price, with the spread charged against the trader. You can close part of a position, add margin, or set take-profit and stop-loss prices.
- **The vault** is the counterparty to every trade. LPs deposit HUSD for shares. NAV is cash minus traders' unrealized PnL. The vault earns fees, funding imbalance and liquidated margin, and pays winning traders. New positions are refused when a market's long/short imbalance would exceed NAV. 10% of the larger side's open interest stays locked against withdrawal.
- **Funding** follows the open-interest skew. With longs at 100% of open interest, longs pay the market's maximum daily rate, and the rate scales down linearly with the skew.
- **Liquidation** happens when equity (margin + PnL − funding) falls to the maintenance margin or below. Anyone can call `Liquidate(id)` and earn 0.5% of size; the vault keeps the rest of the margin.
- **Triggers:** anyone can call `ExecuteTrigger(id)` once a take-profit or stop-loss price is crossed, and earns 0.50 HUSD from the position.
- **Staleness:** trading refuses oracle prices older than 20 minutes.

```sh
# open a 5x long on BTC with 100 HUSD margin, take-profit at $50,000
gnokey maketx call -pkgpath gno.land/r/$NS/hearth/husd -func Approve -args $PERP_ADDR -args 100000000 ...
gnokey maketx call -pkgpath gno.land/r/$NS/hearth/perp -func OpenPosition \
  -args BTC -args true -args 100000000 -args 497000000 -args 5000000000000 -args 0 ...
gnokey query vm/qeval -data 'gno.land/r/'$NS'/hearth/perp.PositionsJSON("<your address>")'
```

## Market bots

`bots/hearthbot.py` (Python standard library plus the `gnokey` binary) runs as a systemd service on a small server. It has three parts:

- **Feeder:** reads BTC and ETH from Coinbase and GNOT from CoinGecko every 20 seconds, and simulates HLUM as a mean-reverting walk with rare jumps. It publishes to the oracle when a price moves 0.4%, with a 14-minute heartbeat.
- **Keeper:** every 25 seconds it scans open positions, liquidates the unhealthy ones and fills triggered TP/SL orders.
- **Traders:** four bots with different temperaments: momentum (ember), contrarian (ash), high leverage (cinder) and slow swing (flint). They open, scale out of, add margin to and close positions, and occasionally supply to the lending pool. They are labelled as bots everywhere in the UI.

Every transaction is simulated first and sent with the simulated gas plus a margin. Opening a position locks a storage deposit of about 0.6 GNOT, most of which comes back on close; a bot that runs low on GNOT closes positions before it opens new ones. The bot keys live only on the server, and the deployer key is never copied there. `scripts/fund-bots.sh` registers the feeder with the oracle, sends the bots gas money, mints test HUSD and seeds the vault.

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

# local chain with every Emberhall package preloaded, gnoweb on :8888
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

- Illustrations are original night paintings made with OpenAI image generation (via Codex) for this project; the app is dark-only to match them.
- Typefaces: Instrument Sans and Instrument Serif (SIL Open Font License).
- Icons: Lucide.

## License

MIT
