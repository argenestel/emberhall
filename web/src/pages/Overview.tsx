import { Check, Flame, HandCoins, Landmark, ShieldAlert, Undo2 } from "lucide-react";
import type { ReactElement } from "react";
import { HealthGauge, TokenIcon } from "../components/bits";
import { ago, hfTone, pct, short, units, usd } from "../lib/format";
import { useHearth } from "../lib/store";
import type { OpenAction } from "./AppShell";

export const KIND_ICON: Record<string, ReactElement> = {
  supply: <Landmark size={16} />,
  withdraw: <Undo2 size={16} />,
  borrow: <HandCoins size={16} />,
  repay: <Check size={16} />,
  liquidate: <ShieldAlert size={16} />,
};

export function Overview({ open, go, theme }: { open: OpenAction; go: (r: string) => void; theme: string }) {
  const { address, account, markets, activity, connect, wallet } = useHearth();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const supplied = account?.collateral ?? 0;
  const debt = account?.debt ?? 0;
  const limit = account?.borrowLimit ?? 0;
  const used = limit > 0 ? debt / limit : 0;
  const hfv = account?.healthFactor ?? -1;
  const tone = hfTone(hfv);

  // net APY weighted by USD value
  let earn = 0, pay = 0;
  for (const m of markets) {
    const p = account?.positions.find((x) => x.key === m.key);
    if (!p) continue;
    earn += ((p.supplied * m.price) / 10 ** m.decimals) * (m.supplyRateBps / 10_000);
    pay += ((p.borrowed * m.price) / 10 ** m.decimals) * (m.borrowRateBps / 10_000);
  }
  const net = supplied - debt;
  const netApy = net > 0 ? ((earn - pay) / net) * 10_000 : 0;

  const supplies = markets.filter((m) => (account?.positions.find((p) => p.key === m.key)?.supplied ?? 0) > 0);
  const borrows = markets.filter((m) => (account?.positions.find((p) => p.key === m.key)?.borrowed ?? 0) > 0);
  const mine = activity.filter((a) => a.user === address).slice(0, 6);

  return (
    <>
      <div className="greet">
        <div className="card hello">
          <img src={theme === "night" ? "/art/hero-night.webp" : "/art/hero-day.webp"} alt="" />
          <div>
            <h2>{greeting}{address ? "," : "."}</h2>
            <div style={{ opacity: 0.8 }}>{address ? <span className="mono">{short(address)}</span> : "Connect Adena to see your positions."}</div>
          </div>
          {address ? (
            <div className="kpis">
              <div><small>Net worth</small><b>{usd(net)}</b></div>
              <div><small>Net APY</small><b>{pct(netApy)}</b></div>
              <div><small>Supplied</small><b>{usd(supplied)}</b></div>
              <div><small>Borrowed</small><b>{usd(debt)}</b></div>
            </div>
          ) : (
            <div><button className="btn btn-light" onClick={connect}><Flame size={16} /> Connect wallet</button></div>
          )}
        </div>
        <div className="card">
          <div className="row"><h3>Health factor</h3><span className={`chip ${tone}`}>{hfv < 0 ? "No debt" : tone === "safe" ? "Safe" : tone === "warn" ? "Watch it" : "At risk"}</span></div>
          <HealthGauge value={hfv} />
          <div className="row" style={{ marginTop: 14 }}><span className="muted">Borrow limit used</span><b className="num">{(used * 100).toFixed(1)}%</b></div>
          <div className="limit-bar">
            <i style={{ width: `${Math.min(100, used * 100)}%`, background: used > 0.9 ? "var(--danger)" : used > 0.7 ? "var(--warn)" : "var(--safe)" }} />
          </div>
          <div className="row faint" style={{ fontSize: 13 }}><span>{usd(debt)} of {usd(limit)}</span><span>Liquidation at HF 1.00</span></div>
        </div>
      </div>

      <div className="grid2">
        <div className="table-card">
          <div className="row" style={{ padding: "16px 18px 0" }}><h3 style={{ margin: 0, fontWeight: 500 }}>Your supplies</h3></div>
          <table className="t">
            <thead><tr><th>Asset</th><th className="r">Balance</th><th className="r">APY</th><th /></tr></thead>
            <tbody>
              {supplies.map((m) => {
                const p = account!.positions.find((x) => x.key === m.key)!;
                return (
                  <tr key={m.key}>
                    <td><div className="asset"><TokenIcon symbol={m.symbol} size={28} /><b>{m.symbol}</b></div></td>
                    <td className="r">{units(p.supplied, m.decimals)}<div className="faint" style={{ fontSize: 12.5 }}>{usd((p.supplied * m.price) / 10 ** m.decimals)}</div></td>
                    <td className="r safe">{pct(m.supplyRateBps)}</td>
                    <td className="r"><div className="actions"><button className="btn btn-ghost btn-sm" onClick={() => open(m, "withdraw")}>Withdraw</button></div></td>
                  </tr>
                );
              })}
              {supplies.length === 0 && <tr><td colSpan={4} className="empty">Nothing supplied yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="table-card">
          <div className="row" style={{ padding: "16px 18px 0" }}><h3 style={{ margin: 0, fontWeight: 500 }}>Your borrows</h3></div>
          <table className="t">
            <thead><tr><th>Asset</th><th className="r">Debt</th><th className="r">APY</th><th /></tr></thead>
            <tbody>
              {borrows.map((m) => {
                const p = account!.positions.find((x) => x.key === m.key)!;
                return (
                  <tr key={m.key}>
                    <td><div className="asset"><TokenIcon symbol={m.symbol} size={28} /><b>{m.symbol}</b></div></td>
                    <td className="r">{units(p.borrowed, m.decimals)}<div className="faint" style={{ fontSize: 12.5 }}>{usd((p.borrowed * m.price) / 10 ** m.decimals)}</div></td>
                    <td className="r">{pct(m.borrowRateBps)}</td>
                    <td className="r"><div className="actions"><button className="btn btn-ghost btn-sm" onClick={() => open(m, "repay")}>Repay</button></div></td>
                  </tr>
                );
              })}
              {borrows.length === 0 && <tr><td colSpan={4} className="empty">No open loans.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="sec-title"><h2>Markets</h2><button className="btn btn-ghost btn-sm" onClick={() => go("app/markets")}>All details</button></div>
      <div className="table-card">
        <table className="t">
          <thead>
            <tr><th>Asset</th><th className="r">Wallet</th><th className="r">Supply APY</th><th className="r">Borrow APY</th><th className="r hide-sm">Liquidity</th><th /></tr>
          </thead>
          <tbody>
            {markets.map((m) => (
              <tr key={m.key}>
                <td><div className="asset"><TokenIcon symbol={m.symbol} /><div><b>{m.symbol}</b><small>{usd(m.price, 4)}</small></div></div></td>
                <td className="r">{address ? units(wallet[m.key] ?? 0, m.decimals, 2) : "—"}</td>
                <td className="r safe">{pct(m.supplyRateBps)}</td>
                <td className="r">{pct(m.borrowRateBps)}</td>
                <td className="r hide-sm">{units(m.cash, m.decimals, 2)}</td>
                <td className="r">
                  <div className="actions">
                    <button className="btn btn-dark btn-sm" onClick={() => open(m, "supply")}>Supply</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => open(m, "borrow")}>Borrow</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sec-title"><h2>{mine.length ? "Your recent activity" : "Recent activity"}</h2></div>
      <div className="card feed">
        {(mine.length ? mine : activity.slice(0, 8)).map((a, i) => {
          const m = markets.find((x) => x.symbol === a.symbol);
          return (
            <div className="feed-row" key={i}>
              <div className="ico">{KIND_ICON[a.kind]}</div>
              <div>
                <b style={{ textTransform: "capitalize" }}>{a.kind}</b> {units(a.amount, m?.decimals ?? 6, 2)} {a.symbol}{" "}
                <small>· {short(a.user)}</small>
              </div>
              <small>{ago(a.time)}</small>
            </div>
          );
        })}
        {activity.length === 0 && <div className="empty">No activity yet. Be the first to light the hearth.</div>}
      </div>
    </>
  );
}
