import { useState } from "react";
import { ActionModal, project, type Mode } from "../components/ActionModal";
import { HealthGauge, TokenIcon } from "../components/bits";
import { ago, hf, pct, units, usd } from "../lib/format";
import type { Market } from "../lib/gno";
import { useHearth } from "../lib/store";

export function Lend() {
  const { markets, account, address, wallet, stats, activity, connect } = useHearth();
  const [modal, setModal] = useState<{ m: Market; mode: Mode } | null>(null);
  const now = project(markets, account, "", 0, 0);
  const totalSupplied = markets.reduce((s, m) => s + (m.totalSupply * m.price) / 10 ** m.decimals, 0);
  const totalBorrowed = markets.reduce((s, m) => s + (m.totalBorrows * m.price) / 10 ** m.decimals, 0);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Lend and borrow</h1>
          <p>Supply GNOT, HUSD or HLUM to earn interest, or borrow against what you supply. Rates rise as a market gets used, and a health factor below 1.00 opens your position to liquidation.</p>
        </div>
      </div>

      <div className="cards num">
        <div><span>Total supplied</span><b>{usd(totalSupplied)}</b><small>across {markets.length} markets</small></div>
        <div><span>Total borrowed</span><b>{usd(totalBorrowed)}</b><small>{totalSupplied ? ((totalBorrowed / totalSupplied) * 100).toFixed(1) : "0"}% of supply</small></div>
        <div><span>Accounts</span><b>{stats?.users ?? "—"}</b><small>{stats?.txs ?? 0} transactions</small></div>
        <div><span>Your health factor</span><b className={account && account.healthFactor >= 0 && account.healthFactor < 11000 ? "warn" : ""}>{account ? hf(account.healthFactor) : "—"}</b><small>{address ? (account?.debt ? "1.00 is the liquidation line" : "No debt") : "Connect to see yours"}</small></div>
      </div>

      <div className="grid-main">
        <div className="stack">
          <div className="panel">
            <div className="panel-head"><h3>Markets</h3></div>
            <div className="tbl-wrap">
              <table className="tbl num">
                <thead>
                  <tr>
                    <th>Asset</th><th className="r">Price</th><th className="r">Supplied</th><th className="r">Supply APY</th>
                    <th className="r">Borrowed</th><th className="r">Borrow APY</th><th className="r">Collateral factor</th>
                    {address && <th className="r">In wallet</th>}<th />
                  </tr>
                </thead>
                <tbody>
                  {markets.map((m) => (
                    <tr key={m.key}>
                      <td><span className="asset"><TokenIcon symbol={m.symbol} size={28} /><span>{m.symbol}<small>{m.name}</small></span></span></td>
                      <td className="r">${(m.price / 1e8).toFixed(m.price < 1e7 ? 5 : 4)}</td>
                      <td className="r">{units(m.totalSupply, m.decimals, 2)}<div className="faint" style={{ fontSize: 11.5 }}>{usd((m.totalSupply * m.price) / 10 ** m.decimals)}</div></td>
                      <td className="r long">{pct(m.supplyRateBps)}</td>
                      <td className="r">{units(m.totalBorrows, m.decimals, 2)}<div className="faint" style={{ fontSize: 11.5 }}>{pct(m.utilBps, 1)} used<span className="util"><i style={{ width: `${Math.min(100, m.utilBps / 100)}%` }} /></span></div></td>
                      <td className="r">{pct(m.borrowRateBps)}</td>
                      <td className="r">{pct(m.collateralFactorBps, 0)}</td>
                      {address && <td className="r">{units(wallet[m.key] ?? 0, m.decimals, 2)}</td>}
                      <td className="r">
                        <span className="act">
                          <button className="btn btn-ember btn-sm" onClick={() => (address ? setModal({ m, mode: "supply" }) : connect())}>Supply</button>
                          <button className="btn btn-ghost btn-sm" onClick={() => (address ? setModal({ m, mode: "borrow" }) : connect())}>Borrow</button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Recent lending activity</h3></div>
            <div className="tbl-wrap">
              <table className="tbl num">
                <tbody>
                  {activity.slice(0, 12).map((a, i) => {
                    const m = markets.find((x) => x.symbol === a.symbol);
                    return (
                      <tr key={i}>
                        <td className="muted" style={{ width: 90 }}>{ago(a.time)}</td>
                        <td style={{ textTransform: "capitalize" }}>{a.kind}</td>
                        <td className="r">{m ? units(a.amount, m.decimals, 2) : a.amount} {a.symbol}</td>
                        <td className="r muted">{a.user.slice(0, 8)}…{a.user.slice(-4)}</td>
                      </tr>
                    );
                  })}
                  {activity.length === 0 && <tr><td className="faint">No activity yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <aside className="panel side-card">
          <div className="panel-head"><h3>Your account</h3></div>
          {!address ? (
            <div className="empty">
              <img src="art/card-supply.webp" alt="" />
              <b>Connect a wallet</b>
              <p>See what you have supplied, what you owe and how far you are from liquidation.</p>
              <button className="btn btn-ember btn-sm" onClick={connect}>Connect wallet</button>
            </div>
          ) : (
            <div className="panel-body" style={{ display: "grid", gap: 14 }}>
              <HealthGauge value={account?.healthFactor ?? -1} />
              <div className="kv num">
                <div><span>Collateral value</span><span>{usd(account?.collateral ?? 0)}</span></div>
                <div><span>Debt</span><span>{usd(account?.debt ?? 0)}</span></div>
                <div><span>Borrow limit</span><span>{usd(account?.borrowLimit ?? 0)}</span></div>
                <div><span>Limit used</span><span>{isFinite(now.used) ? (now.used * 100).toFixed(1) + "%" : "∞"}</span></div>
              </div>
              <div style={{ display: "grid", gap: 8 }}>
                {(account?.positions ?? []).filter((p) => p.supplied || p.borrowed).map((p) => {
                  const m = markets.find((x) => x.key === p.key)!;
                  return (
                    <div key={p.key} className="row" style={{ borderTop: "1px solid var(--line)", paddingTop: 8 }}>
                      <span className="asset" style={{ display: "flex", gap: 8, alignItems: "center" }}><TokenIcon symbol={p.symbol} size={22} /> {p.symbol}</span>
                      <span className="num right" style={{ fontSize: 12.5 }}>
                        {p.supplied > 0 && <div className="long">+{units(p.supplied, m.decimals, 2)} supplied</div>}
                        {p.borrowed > 0 && <div className="short">−{units(p.borrowed, m.decimals, 2)} borrowed</div>}
                      </span>
                      <span className="act">
                        {p.supplied > 0 && <button className="btn btn-quiet btn-sm" onClick={() => setModal({ m, mode: "withdraw" })}>Withdraw</button>}
                        {p.borrowed > 0 && <button className="btn btn-quiet btn-sm" onClick={() => setModal({ m, mode: "repay" })}>Repay</button>}
                      </span>
                    </div>
                  );
                })}
                {!(account?.positions ?? []).some((p) => p.supplied || p.borrowed) && <p className="note">Nothing supplied yet. Supply an asset to start earning, then borrow against it.</p>}
              </div>
            </div>
          )}
        </aside>
      </div>
      {modal && <ActionModal market={modal.m} initial={modal.mode} onClose={() => setModal(null)} />}
    </div>
  );
}
