import { ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { PATHS, tokenRealm } from "../config";
import { HealthChip, TokenIcon } from "../components/bits";
import { call, type Call } from "../lib/adena";
import { hfTone, short, toBase, units, usd } from "../lib/format";
import { pool, type AccountView, type RiskRow } from "../lib/gno";
import { useHearth } from "../lib/store";

export function Watchtower() {
  const { atRisk, address } = useHearth();
  const [target, setTarget] = useState<RiskRow | null>(null);
  const liquidatable = atRisk.filter((r) => r.healthFactor < 10_000);

  return (
    <>
      <div className="card hello" style={{ minHeight: 170, marginBottom: 14 }}>
        <img src="/art/card-health.webp" alt="" />
        <div>
          <h2>The Watchtower</h2>
          <div style={{ opacity: 0.85, maxWidth: 560 }}>
            Every borrower, sorted by health. When one drops below 1.00, anyone can repay up to half of a debt and
            receive that much collateral plus the market's liquidation bonus.
          </div>
        </div>
        <div className="kpis">
          <div><small>Borrowers</small><b>{atRisk.length}</b></div>
          <div><small>Liquidatable now</small><b>{liquidatable.length}</b></div>
        </div>
      </div>

      <div className="table-card">
        <table className="t">
          <thead><tr><th>Account</th><th className="r">Collateral</th><th className="r">Debt</th><th className="r">Health</th><th /></tr></thead>
          <tbody>
            {atRisk.map((r) => (
              <tr key={r.address}>
                <td className="mono">{short(r.address)}{r.address === address && <span className="chip" style={{ marginLeft: 8 }}>you</span>}</td>
                <td className="r">{usd(r.collateral)}</td>
                <td className="r">{usd(r.debt)}</td>
                <td className="r"><HealthChip value={r.healthFactor} /></td>
                <td className="r">
                  <button className="btn btn-sm btn-amber" disabled={r.healthFactor >= 10_000 || r.address === address} onClick={() => setTarget(r)}>
                    <ShieldAlert size={14} /> Liquidate
                  </button>
                </td>
              </tr>
            ))}
            {atRisk.length === 0 && <tr><td colSpan={5} className="empty">No open loans yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {target && <LiquidateModal row={target} onClose={() => setTarget(null)} />}
    </>
  );
}

function LiquidateModal({ row, onClose }: { row: RiskRow; onClose: () => void }) {
  const { markets, address, poolAddress, wallet, toast, refresh, connect } = useHearth();
  const [acct, setAcct] = useState<AccountView | null>(null);
  const [debtKey, setDebtKey] = useState("");
  const [collKey, setCollKey] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    pool.account(row.address).then((a) => {
      setAcct(a);
      const d = [...a.positions].filter((p) => p.borrowed > 0).sort((x, y) => y.borrowed - x.borrowed)[0];
      const c = [...a.positions].filter((p) => p.supplied > 0).sort((x, y) => y.supplied - x.supplied)[0];
      if (d) setDebtKey(d.key);
      if (c) setCollKey(c.key);
    });
  }, [row.address]);

  const dm = markets.find((m) => m.key === debtKey);
  const cm = markets.find((m) => m.key === collKey);
  const dpos = acct?.positions.find((p) => p.key === debtKey);
  const cpos = acct?.positions.find((p) => p.key === collKey);
  const maxRepay = dpos ? Math.floor(dpos.borrowed / 2) : 0;
  const amount = dm ? toBase(input, dm.decimals) : 0;
  const repay = Math.min(amount, maxRepay);
  const seize = dm && cm && cm.price ? Math.floor((((repay * dm.price) / 10 ** dm.decimals) * (1 + cm.liqBonusBps / 10_000) * 10 ** cm.decimals) / cm.price) : 0;
  const profit = dm && cm ? (seize * cm.price) / 10 ** cm.decimals - (repay * dm.price) / 10 ** dm.decimals : 0;

  async function submit() {
    if (!address) return connect();
    if (!dm || !cm || !poolAddress) return;
    setBusy(true);
    try {
      const calls: Call[] = [];
      if (dm.native) {
        calls.push({ pkgPath: PATHS.pool, func: "LiquidateNative", args: [row.address, cm.key], send: `${repay}ugnot` });
      } else {
        calls.push({ pkgPath: tokenRealm(dm.key)!, func: "Approve", args: [poolAddress, String(repay)] });
        calls.push({ pkgPath: PATHS.pool, func: "Liquidate", args: [row.address, dm.key, cm.key, String(repay)] });
      }
      await call(address, calls);
      toast({ tone: "ok", title: "Liquidation confirmed", body: `Repaid ${units(repay, dm.decimals)} ${dm.symbol}, received ~${units(seize, cm.decimals)} ${cm.symbol} as supply.` });
      await refresh();
      onClose();
    } catch (e: any) {
      toast({ tone: "err", title: "Liquidation failed", body: e?.message ?? String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head">
          <h3>Liquidate <span className="mono" style={{ fontSize: 15 }}>{short(row.address)}</span></h3>
          <HealthChip value={row.healthFactor} />
        </div>
        <div className="modal-body">
          {!acct ? <div className="empty">Loading position…</div> : (
            <>
              <div className="kv" style={{ marginTop: 0 }}>
                <div><span>Repay debt in</span>
                  <select value={debtKey} onChange={(e) => setDebtKey(e.target.value)} className="btn btn-ghost btn-sm">
                    {acct.positions.filter((p) => p.borrowed > 0).map((p) => <option key={p.key} value={p.key}>{p.symbol} — owes {units(p.borrowed, markets.find((m) => m.key === p.key)?.decimals ?? 6, 2)}</option>)}
                  </select>
                </div>
                <div><span>Seize collateral</span>
                  <select value={collKey} onChange={(e) => setCollKey(e.target.value)} className="btn btn-ghost btn-sm">
                    {acct.positions.filter((p) => p.supplied > 0).map((p) => <option key={p.key} value={p.key}>{p.symbol} — has {units(p.supplied, markets.find((m) => m.key === p.key)?.decimals ?? 6, 2)}</option>)}
                  </select>
                </div>
              </div>
              {dm && (
                <>
                  <div className="amount">
                    <TokenIcon symbol={dm.symbol} size={28} />
                    <input inputMode="decimal" placeholder="0.00" value={input} onChange={(e) => setInput(e.target.value.replace(",", "."))} />
                    <button className="max" onClick={() => setInput(String(Math.min(maxRepay, wallet[dm.key] ?? 0) / 10 ** dm.decimals))}>MAX</button>
                  </div>
                  <div className="kv">
                    <div><span>Close factor cap</span><span>{units(maxRepay, dm.decimals)} {dm.symbol}</span></div>
                    <div><span>Your wallet</span><span>{units(wallet[dm.key] ?? 0, dm.decimals)} {dm.symbol}</span></div>
                    {cm && <div><span>You receive (as supply)</span><span>{units(seize, cm.decimals)} {cm.symbol}{cpos && seize > cpos.supplied ? " (capped)" : ""}</span></div>}
                    <div><span>Bonus value</span><span className="safe">{usd(profit)}</span></div>
                  </div>
                </>
              )}
              <button className="btn btn-amber btn-block" disabled={busy || !dm || !cm || repay <= 0 || hfTone(row.healthFactor) !== "danger"} onClick={submit}>
                {!address ? "Connect wallet" : busy ? "Confirm in Adena…" : "Liquidate"}
              </button>
              <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={onClose}>Cancel</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
