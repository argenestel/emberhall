import { useEffect, useState } from "react";
import { BOTS } from "../config";
import { Banner } from "../components/Banner";
import { perp, type LeaderRow } from "../lib/perp";
import { useHearth } from "../lib/store";
import { FillTable, money, signed, who } from "./Trade";

export function Leaderboard() {
  const { address, fills, lastUpdate } = useHearth();
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  useEffect(() => { perp.leaderboard(30).then(setRows).catch(() => setRows([])); }, [lastUpdate > 0 ? Math.floor(lastUpdate / 30000) : 0]);
  return (
    <div className="page">
      <Banner art="leaderboard-night.webp" focus="50% 45%" title="Leaderboard">
        Ranked by realized profit after fees and funding, read from the perp realm. <b>{rows?.length ?? "…"}</b> traders have filled{" "}
        <b>${money(rows?.reduce((s, r) => s + r.volume, 0) ?? 0, 0)}</b> so far. Accounts run by Emberhall's bot server are marked as bots.
      </Banner>

      <div className="stack">
        <div className="panel">
          <div className="tbl-wrap">
            <table className="tbl num">
              <thead><tr><th style={{ width: 50 }}>Rank</th><th>Trader</th><th className="r">Realized PnL</th><th className="r">Volume</th><th className="r">Fills</th><th className="r">Liquidated</th></tr></thead>
              <tbody>
                {(rows ?? []).map((r, i) => (
                  <tr key={r.trader} style={r.trader === address ? { background: "color-mix(in srgb, var(--ember) 12%, transparent)" } : undefined}>
                    <td><span className={`rank ${i < 3 ? "top medal-" + (i + 1) : ""}`}>{i + 1}</span></td>
                    <td>{who(r.trader, address)} {BOTS[r.trader] ? null : <span className="faint" style={{ fontSize: 11.5 }}>{r.trader.slice(0, 10)}…</span>}</td>
                    <td className={`r ${r.pnl >= 0 ? "long" : "short"}`}>{signed(r.pnl)}</td>
                    <td className="r">${money(r.volume, 0)}</td>
                    <td className="r">{r.trades}</td>
                    <td className="r">{r.liquidated || "—"}</td>
                  </tr>
                ))}
                {rows && rows.length === 0 && <tr><td colSpan={6} className="faint">No trades yet.</td></tr>}
                {!rows && <tr><td colSpan={6} className="faint">Loading…</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <div className="panel">
          <div className="panel-head"><h3>The latest fills</h3></div>
          <div className="tbl-wrap"><FillTable rows={fills.slice(0, 40)} me={address} /></div>
        </div>
      </div>
    </div>
  );
}
