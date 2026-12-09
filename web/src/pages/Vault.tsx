import { useState } from "react";
import { HUSD_KEY, PATHS } from "../config";
import { call } from "../lib/adena";
import { toBase } from "../lib/format";
import { useHearth } from "../lib/store";
import { money, signed } from "./Trade";

export function Vault() {
  const { vault, perpMarkets, address, wallet, perpAddress, connect, refresh, toast } = useHearth();
  const [mode, setMode] = useState<"deposit" | "withdraw">("deposit");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bal = wallet[HUSD_KEY] ?? 0;
  const amount = toBase(input, 6);
  const sharePrice = vault && vault.totalShares > 0 ? (vault.nav + 1e6) / (vault.totalShares + 1e6) : 1;
  const oi = perpMarkets.reduce((s, m) => s + m.longSize + m.shortSize, 0);
  const free = vault ? Math.max(0, vault.cash - vault.reserved) : 0;

  async function submit() {
    if (!address) return connect();
    if (!perpAddress || !vault) return;
    setBusy(true);
    try {
      if (mode === "deposit") {
        await call(address, [
          { pkgPath: PATHS.husd, func: "Approve", args: [perpAddress, String(amount)] },
          { pkgPath: PATHS.perp, func: "DepositLiquidity", args: [String(amount)] },
        ], 40_000_000);
        toast({ tone: "ok", title: "Deposited to the vault", body: `${money(amount)} HUSD` });
      } else {
        const shares = amount >= vault.lpValue ? 0 : Math.floor(amount / sharePrice);
        await call(address, [{ pkgPath: PATHS.perp, func: "WithdrawLiquidity", args: [String(shares)] }], 40_000_000);
        toast({ tone: "ok", title: "Withdrawn from the vault" });
      }
      setInput("");
      await refresh();
    } catch (e: any) {
      toast({ tone: "err", title: mode === "deposit" ? "Deposit failed" : "Withdrawal failed", body: e?.message ?? String(e) });
    } finally {
      setBusy(false);
    }
  }

  const max = mode === "deposit" ? bal : vault?.lpValue ?? 0;
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>The liquidity vault</h1>
          <p>Every perp trade on Hearth is made against this vault. It earns opening and closing fees, funding from the crowded side and the margin of liquidated traders, and it pays out when traders win.</p>
        </div>
      </div>
      <div className="cards num">
        <div><span>Net asset value</span><b>${money(vault?.nav ?? 0, 0)}</b><small>cash minus what traders are owed</small></div>
        <div><span>Fees earned</span><b>${money(vault?.feesEarned ?? 0)}</b><small>since launch</small></div>
        <div><span>Traders' open PnL</span><b className={(vault?.traderPnl ?? 0) > 0 ? "short" : "long"}>{signed(vault?.traderPnl ?? 0)}</b><small>positive means the vault is down</small></div>
        <div><span>Open interest</span><b>${money(oi, 0)}</b><small>{vault?.openPositions ?? 0} positions, {vault?.traders ?? 0} traders</small></div>
      </div>
      <div className="grid-main">
        <div className="panel">
          <div className="panel-head"><h3>How the vault makes and loses money</h3></div>
          <div className="panel-body" style={{ display: "grid", gap: 12, color: "var(--ink-2)", maxWidth: "72ch" }}>
            <p style={{ margin: 0 }}>Deposits buy vault shares at the current share price, <b className="num" style={{ color: "var(--ink)" }}>{sharePrice.toFixed(6)} HUSD</b>. The share price rises when the vault earns and falls when traders realize profits.</p>
            <p style={{ margin: 0 }}>A slice of open interest stays locked so winning traders can always be paid. Right now <b className="num" style={{ color: "var(--ink)" }}>${money(vault?.reserved ?? 0)}</b> is locked and <b className="num" style={{ color: "var(--ink)" }}>${money(free)}</b> can be withdrawn.</p>
            <p style={{ margin: 0 }}>New positions are refused when the long and short imbalance in a market would exceed the vault's net asset value, so one side cannot outgrow the money backing it.</p>
            <table className="tbl num" style={{ marginTop: 6 }}>
              <thead><tr><th>Market</th><th className="r">Longs</th><th className="r">Shorts</th><th className="r">Net exposure</th><th className="r">Funding per day</th></tr></thead>
              <tbody>
                {perpMarkets.map((m) => (
                  <tr key={m.symbol}>
                    <td>{m.symbol}-PERP</td>
                    <td className="r long">${money(m.longSize, 0)}</td>
                    <td className="r short">${money(m.shortSize, 0)}</td>
                    <td className="r">{m.longSize === m.shortSize ? "flat" : `${m.longSize > m.shortSize ? "short" : "long"} $${money(Math.abs(m.longSize - m.shortSize), 0)}`}</td>
                    <td className="r">{(m.fundingBpsDay / 100).toFixed(3)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="note">Net exposure is the vault's side: when traders are net long, the vault is net short.</p>
          </div>
        </div>
        <aside className="panel side-card">
          <div className="panel-head">
            <div className="ptabs">
              <button className={mode === "deposit" ? "on" : ""} onClick={() => { setMode("deposit"); setInput(""); }}>Deposit</button>
              <button className={mode === "withdraw" ? "on" : ""} onClick={() => { setMode("withdraw"); setInput(""); }}>Withdraw</button>
            </div>
          </div>
          <div className="panel-body" style={{ display: "grid", gap: 14 }}>
            <div className="kv num">
              <div><span>Your position</span><span>{address ? `$${money(vault?.lpValue ?? 0)}` : "—"}</span></div>
              <div><span>Your share of the vault</span><span>{address && vault?.totalShares ? ((vault.lpShares / vault.totalShares) * 100).toFixed(3) + "%" : "—"}</span></div>
            </div>
            <div className="field">
              <label><span>{mode === "deposit" ? "Amount to deposit" : "Amount to withdraw"}</span>
                <button onClick={() => setInput(String(max / 1e6))} disabled={!address}>Max {money(max)}</button>
              </label>
              <div className="input"><input inputMode="decimal" placeholder="0.00" value={input} onChange={(e) => setInput(e.target.value.replace(",", "."))} /><span>HUSD</span></div>
            </div>
            <button className="btn btn-ember btn-lg btn-block" disabled={busy || (!!address && (amount <= 0 || amount > max))} onClick={submit}>
              {!address ? "Connect wallet" : busy ? "Confirm in Adena…" : mode === "deposit" ? "Deposit HUSD" : "Withdraw HUSD"}
            </button>
            <p className="note">Withdrawals are limited to the unlocked part of the vault.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
