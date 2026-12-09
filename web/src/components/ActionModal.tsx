import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { PATHS, tokenRealm } from "../config";
import { call, type Call } from "../lib/adena";
import { fromBase, hf, hfTone, pct, toBase, units, usd } from "../lib/format";
import type { AccountView, Market } from "../lib/gno";
import { useHearth } from "../lib/store";
import { TokenIcon } from "./bits";

export type Mode = "supply" | "withdraw" | "borrow" | "repay";

const LABEL: Record<Mode, string> = { supply: "Supply", withdraw: "Withdraw", borrow: "Borrow", repay: "Repay" };

/** Health factor (1e4 scale, -1 = no debt) and borrow-limit usage after applying a delta to one market. */
export function project(markets: Market[], acct: AccountView | null, key: string, dSupply: number, dDebt: number) {
  let lt = 0, limit = 0, debt = 0;
  for (const m of markets) {
    const p = acct?.positions.find((x) => x.key === m.key);
    let s = p?.supplied ?? 0;
    let d = p?.borrowed ?? 0;
    if (m.key === key) {
      s = Math.max(0, s + dSupply);
      d = Math.max(0, d + dDebt);
    }
    const sv = (s * m.price) / 10 ** m.decimals;
    lt += (sv * m.liqThresholdBps) / 10_000;
    limit += (sv * m.collateralFactorBps) / 10_000;
    debt += (d * m.price) / 10 ** m.decimals;
  }
  const h = debt <= 0 ? -1 : Math.floor((lt / debt) * 10_000);
  return { hf: h, used: limit > 0 ? debt / limit : debt > 0 ? Infinity : 0, debt, limit };
}

export function ActionModal({ market, initial, onClose }: { market: Market; initial: Mode; onClose: () => void }) {
  const { markets, account, wallet, address, poolAddress, connect, refresh, toast } = useHearth();
  const [mode, setMode] = useState<Mode>(initial);
  const [input, setInput] = useState("");
  const [isMax, setIsMax] = useState(false);
  const [busy, setBusy] = useState(false);

  const pos = account?.positions.find((p) => p.key === market.key);
  const bal = wallet[market.key] ?? 0;
  const gasReserve = market.native ? 2_000_000 : 0; // keep ~2 GNOT for fees

  const max = useMemo(() => {
    switch (mode) {
      case "supply": return Math.max(0, bal - gasReserve);
      case "withdraw": return pos?.maxWithdraw ?? 0;
      case "borrow": return Math.floor((pos?.maxBorrow ?? 0) * 0.995);
      case "repay": return Math.min(pos?.borrowed ?? 0, Math.max(0, bal - gasReserve));
    }
  }, [mode, bal, pos, gasReserve]);

  const amount = isMax ? max : toBase(input, market.decimals);
  const sign = { supply: [1, 0], withdraw: [-1, 0], borrow: [0, 1], repay: [0, -1] }[mode];
  const now = project(markets, account, market.key, 0, 0);
  const next = project(markets, account, market.key, sign[0] * amount, sign[1] * amount);
  const rate = mode === "supply" || mode === "withdraw" ? market.supplyRateBps : market.borrowRateBps;

  const problem = !address
    ? null
    : amount <= 0
      ? "Enter an amount"
      : amount > max && !(mode === "repay" && amount <= bal)
        ? mode === "borrow" ? "Above your borrow limit" : mode === "withdraw" ? "Above what you can withdraw" : "Not enough balance"
        : (mode === "borrow" || mode === "withdraw") && next.hf >= 0 && next.hf < 10_000
          ? "Would make your position liquidatable"
          : null;

  async function submit() {
    if (!address) return connect();
    if (!poolAddress) return toast({ tone: "err", title: "Pool address not loaded yet" });
    setBusy(true);
    try {
      const calls: Call[] = [];
      const realm = tokenRealm(market.key);
      const amt = String(amount);
      if (mode === "supply") {
        if (market.native) calls.push({ pkgPath: PATHS.pool, func: "SupplyNative", send: `${amt}ugnot` });
        else {
          calls.push({ pkgPath: realm!, func: "Approve", args: [poolAddress, amt] });
          calls.push({ pkgPath: PATHS.pool, func: "Supply", args: [market.key, amt] });
        }
      } else if (mode === "withdraw") {
        calls.push({ pkgPath: PATHS.pool, func: "Withdraw", args: [market.key, isMax ? "0" : amt] });
      } else if (mode === "borrow") {
        calls.push({ pkgPath: PATHS.pool, func: "Borrow", args: [market.key, amt] });
      } else {
        // full repay: cover interest accrued until the tx lands; the pool refunds or caps the excess
        const full = isMax || amount >= (pos?.borrowed ?? 0);
        const pay = full ? Math.ceil((pos?.borrowed ?? 0) * 1.002) + 10 : amount;
        if (market.native) calls.push({ pkgPath: PATHS.pool, func: "RepayNative", send: `${Math.min(pay, bal - 1_000_000)}ugnot` });
        else {
          calls.push({ pkgPath: realm!, func: "Approve", args: [poolAddress, String(Math.min(pay, bal))] });
          calls.push({ pkgPath: PATHS.pool, func: "Repay", args: [market.key, full ? "0" : amt] });
        }
      }
      const hash = await call(address, calls);
      toast({ tone: "ok", title: `${LABEL[mode]} confirmed`, body: `${units(amount, market.decimals)} ${market.symbol}${hash ? " · tx " + hash.slice(0, 10) + "…" : ""}` });
      await refresh();
      onClose();
    } catch (e: any) {
      toast({ tone: "err", title: `${LABEL[mode]} failed`, body: e?.message ?? String(e) });
    } finally {
      setBusy(false);
    }
  }

  const tone = hfTone(next.hf);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={`${LABEL[mode]} ${market.symbol}`}>
        <div className="modal-head">
          <div className="asset">
            <TokenIcon symbol={market.symbol} />
            <div>
              <h3>{market.symbol}</h3>
              <small className="faint">{market.name} · ${(market.price / 1e8).toFixed(4)}</small>
            </div>
          </div>
          <button className="icon-btn" style={{ background: "var(--surface-2)", color: "var(--ink)", border: 0 }} onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="tabs">
          {(Object.keys(LABEL) as Mode[]).map((m) => (
            <button key={m} className={m === mode ? "on" : ""} onClick={() => { setMode(m); setInput(""); setIsMax(false); }}>
              {LABEL[m]}
            </button>
          ))}
        </div>
        <div className="modal-body">
          <div className="amount">
            <input
              inputMode="decimal"
              placeholder="0.00"
              value={isMax ? fromBase(max, market.decimals) : input}
              onChange={(e) => { setIsMax(false); setInput(e.target.value.replace(",", ".")); }}
              autoFocus
            />
            <span className="muted">{market.symbol}</span>
            <button className="max" onClick={() => setIsMax(true)}>MAX</button>
          </div>
          <div className="row note">
            <span>≈ {usd((amount * market.price) / 10 ** market.decimals)}</span>
            <span>
              {mode === "supply" || mode === "repay" ? "Wallet" : mode === "withdraw" ? "Withdrawable" : "Available"}:{" "}
              {units(mode === "supply" || mode === "repay" ? bal : max, market.decimals)}
            </span>
          </div>
          <div className="kv">
            <div><span>{mode === "supply" || mode === "withdraw" ? "Supply APY" : "Borrow APY"}</span><span className="num">{pct(rate)}</span></div>
            <div><span>Supplied</span><span className="num">{units(pos?.supplied ?? 0, market.decimals)} {market.symbol}</span></div>
            <div><span>Borrowed</span><span className="num">{units(pos?.borrowed ?? 0, market.decimals)} {market.symbol}</span></div>
            <div>
              <span>Health factor</span>
              <span className="num">
                {hf(now.hf)} → <b className={tone}>{hf(next.hf)}</b>
              </span>
            </div>
            <div>
              <span>Borrow limit used</span>
              <span className="num">
                {fmtUsed(now.used)} → {fmtUsed(next.used)}
              </span>
            </div>
            {market.native ? null : (mode === "supply" || mode === "repay") && (
              <div><span>Steps</span><span className="faint">Approve + {LABEL[mode]} in one transaction</span></div>
            )}
          </div>
          <button className="btn btn-amber btn-block" disabled={busy || (!!address && !!problem)} onClick={submit}>
            {!address ? "Connect wallet" : busy ? "Confirm in Adena…" : problem ?? `${LABEL[mode]} ${market.symbol}`}
          </button>
          <p className="note">
            Liquidation starts below 1.00. Collateral factor {pct(market.collateralFactorBps, 0)}, liquidation threshold{" "}
            {pct(market.liqThresholdBps, 0)}, bonus {pct(market.liqBonusBps, 0)}.
          </p>
        </div>
      </div>
    </div>
  );
}

function fmtUsed(u: number) {
  if (!isFinite(u)) return "∞";
  return (u * 100).toFixed(1) + "%";
}
