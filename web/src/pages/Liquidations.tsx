import { useState } from "react";
import { PATHS } from "../config";
import { Banner } from "../components/Banner";
import { HealthChip } from "../components/bits";
import { LiquidateModal } from "../components/LiquidateModal";
import { call } from "../lib/adena";
import { hfTone, usd } from "../lib/format";
import type { RiskRow } from "../lib/gno";
import { useHearth } from "../lib/store";
import { money, px, signed, who } from "./Trade";

export function Liquidations() {
  const { openPositions, atRisk, address, fills, connect, refresh, toast } = useHearth();
  const [row, setRow] = useState<RiskRow | null>(null);
  const near = [...openPositions]
    .filter((p) => p.liqPrice > 0 && p.markPrice > 0)
    .map((p) => ({ p, dist: Math.abs(p.markPrice - p.liqPrice) / p.markPrice }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 25);
  const recent = fills.filter((f) => f.kind === "liquidate").slice(0, 10);

  async function liquidate(id: number) {
    if (!address) return connect();
    try {
      await call(address, [{ pkgPath: PATHS.perp, func: "Liquidate", args: [String(id)] }], 40_000_000);
      toast({ tone: "ok", title: `Liquidated #${id}`, body: "The fee was sent to your wallet." });
      refresh();
    } catch (e: any) {
      toast({ tone: "err", title: "Liquidation failed", body: e?.message ?? String(e) });
    }
  }

  return (
    <div className="page">
      <Banner art="card-health.webp" focus="50% 50%" title="Liquidations">
        {near.length ? <>The closest of <b>{openPositions.length}</b> open perp positions is <b>{(near[0].dist * 100).toFixed(2)}%</b> from its liquidation price. </> : "No perp positions are open. "}
        Anyone can liquidate and keep the fee: 0.5% of size on perps, the market's bonus on loans. Emberhall's keeper checks every 25 seconds, so be quick.
      </Banner>

      <div className="stack">
        <div className="panel">
          <div className="panel-head"><h3>Closest to the edge</h3></div>
          <div className="tbl-wrap">
            <table className="tbl num">
              <thead><tr><th>Position</th><th>Trader</th><th className="r">Size</th><th className="r">Mark</th><th className="r">Liq. price</th><th className="r">Distance</th><th className="r">Fee if liquidated</th><th /></tr></thead>
              <tbody>
                {near.map(({ p, dist }) => (
                  <tr key={p.id}>
                    <td>#{p.id} {p.market}-PERP <span className={`chip ${p.long ? "long" : "short"}`}>{p.long ? "Long" : "Short"}</span></td>
                    <td className="muted">{who(p.owner, address)}</td>
                    <td className="r">${money(p.size, 0)}</td>
                    <td className="r">{px(p.markPrice, p.market)}</td>
                    <td className="r warn">{px(p.liqPrice, p.market)}</td>
                    <td className={`r ${p.liquidatable ? "short" : dist < 0.02 ? "warn" : ""}`}>
                      <span className="distbar" aria-hidden><i style={{ width: `${Math.max(4, Math.min(100, (1 - Math.min(dist, 0.25) / 0.25) * 100))}%` }} className={p.liquidatable || dist < 0.02 ? "hot" : dist < 0.06 ? "warm" : ""} /></span>
                      {p.liquidatable ? "now" : (dist * 100).toFixed(2) + "%"}
                    </td>
                    <td className="r">${money(p.size * 0.005)}</td>
                    <td className="r">{p.liquidatable && <button className="btn btn-ember btn-sm" onClick={() => liquidate(p.id)}>Liquidate</button>}</td>
                  </tr>
                ))}
                {near.length === 0 && <tr><td colSpan={8} className="faint">No open perp positions.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><h3>Borrowers by health</h3></div>
          <div className="tbl-wrap">
            <table className="tbl num">
              <thead><tr><th>Borrower</th><th className="r">Health</th><th className="r">Collateral</th><th className="r">Debt</th><th /></tr></thead>
              <tbody>
                {atRisk.map((r) => (
                  <tr key={r.address}>
                    <td className="muted">{who(r.address, address)}</td>
                    <td className="r"><HealthChip value={r.healthFactor} /></td>
                    <td className="r">{usd(r.collateral)}</td>
                    <td className="r">{usd(r.debt)}</td>
                    <td className="r">{hfTone(r.healthFactor) === "danger" && <button className="btn btn-ember btn-sm" onClick={() => setRow(r)}>Liquidate</button>}</td>
                  </tr>
                ))}
                {atRisk.length === 0 && <tr><td colSpan={5} className="faint">Nobody is borrowing right now.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><h3>Recently liquidated</h3></div>
          <div className="tbl-wrap">
            <table className="tbl num">
              <tbody>
                {recent.map((f, i) => (
                  <tr key={i}>
                    <td>{f.market}-PERP {f.long ? "long" : "short"}</td>
                    <td className="muted">{who(f.trader, address)}</td>
                    <td className="r">${money(f.size, 0)} at {px(f.price, f.market)}</td>
                    <td className="r short">{signed(f.pnl)}</td>
                  </tr>
                ))}
                {recent.length === 0 && <tr><td className="faint">No liquidations among the latest fills.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      {row && <LiquidateModal row={row} onClose={() => setRow(null)} />}
    </div>
  );
}
