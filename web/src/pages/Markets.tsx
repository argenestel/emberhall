import { useEffect, useState } from "react";
import { Sparkline, TokenIcon } from "../components/bits";
import { ago, pct, units, usd } from "../lib/format";
import { oracle, type Market } from "../lib/gno";
import { useHearth } from "../lib/store";
import type { OpenAction } from "./AppShell";

export function Markets({ open }: { open: OpenAction }) {
  const { markets } = useHearth();
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {markets.map((m) => <MarketCard key={m.key} m={m} open={open} />)}
    </div>
  );
}

function MarketCard({ m, open }: { m: Market; open: OpenAction }) {
  const [hist, setHist] = useState<[number, number][]>([]);
  useEffect(() => {
    oracle.history(m.key).then(setHist).catch(() => {});
  }, [m.key, m.priceUpdatedAt]);

  return (
    <div className="card">
      <div className="row" style={{ flexWrap: "wrap" }}>
        <div className="asset">
          <TokenIcon symbol={m.symbol} size={42} />
          <div>
            <b style={{ fontSize: 18 }}>{m.name}</b>
            <small className="mono">{m.native ? "native ugnot" : m.key}</small>
          </div>
        </div>
        <div className="actions">
          <button className="btn btn-dark btn-sm" onClick={() => open(m, "supply")}>Supply</button>
          <button className="btn btn-ghost btn-sm" onClick={() => open(m, "borrow")}>Borrow</button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 18, marginTop: 20 }}>
        <Stat label="Oracle price" value={usd(m.price, 4)} sub={m.priceUpdatedAt ? `updated ${ago(m.priceUpdatedAt)}` : "no price"}>
          <Sparkline points={hist.map((h) => h[1])} width={140} />
        </Stat>
        <Stat label="Total supplied" value={units(m.totalSupply, m.decimals, 2)} sub={usd((m.totalSupply * m.price) / 10 ** m.decimals)} />
        <Stat label="Total borrowed" value={units(m.totalBorrows, m.decimals, 2)} sub={usd((m.totalBorrows * m.price) / 10 ** m.decimals)} />
        <Stat label="Supply / borrow APY" value={`${pct(m.supplyRateBps)} / ${pct(m.borrowRateBps)}`} sub={`utilization ${pct(m.utilBps, 1)}`} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 24, marginTop: 22 }} className="grid2">
        <div>
          <div className="faint" style={{ fontSize: 13, marginBottom: 6 }}>Interest rate model</div>
          <RateCurve m={m} />
        </div>
        <div className="kv" style={{ margin: 0 }}>
          <div><span>Collateral factor</span><span>{pct(m.collateralFactorBps, 0)}</span></div>
          <div><span>Liquidation threshold</span><span>{pct(m.liqThresholdBps, 0)}</span></div>
          <div><span>Liquidation bonus</span><span>{pct(m.liqBonusBps, 0)}</span></div>
          <div><span>Reserve factor</span><span>{pct(m.reserveFactorBps, 0)}</span></div>
          <div><span>Available liquidity</span><span>{units(m.cash, m.decimals, 2)} {m.symbol}</span></div>
          <div><span>Reserves</span><span>{units(m.reserves, m.decimals, 4)} {m.symbol}</span></div>
          <div><span>Caps (supply / borrow)</span><span>{m.supplyCap ? units(m.supplyCap, m.decimals, 0) : "none"} / {m.borrowCap ? units(m.borrowCap, m.decimals, 0) : "none"}</span></div>
          {m.paused && <div><span>Status</span><span className="chip warn">Paused</span></div>}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, children }: { label: string; value: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div>
      <div className="faint" style={{ fontSize: 13 }}>{label}</div>
      <div className="serif" style={{ fontSize: 28, lineHeight: 1.2 }}>{value}</div>
      {sub && <div className="faint" style={{ fontSize: 12.5 }}>{sub}</div>}
      {children}
    </div>
  );
}

function borrowRate(m: Market, u: number) {
  const { base, slope1, slope2, kink } = m.model;
  if (u <= kink) return base + (u * slope1) / kink;
  return base + slope1 + ((u - kink) * slope2) / (10_000 - kink);
}

function RateCurve({ m }: { m: Market }) {
  const W = 420, H = 150, pad = 4;
  const pts: [number, number][] = [];
  for (let u = 0; u <= 10_000; u += 250) pts.push([u, borrowRate(m, u)]);
  const maxR = Math.max(...pts.map((p) => p[1]), 1);
  const x = (u: number) => pad + (u / 10_000) * (W - 2 * pad);
  const y = (r: number) => H - pad - (r / maxR) * (H - 2 * pad);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ");
  const sup = pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y((p[1] * p[0] * (10_000 - m.reserveFactorBps)) / 1e8).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H + 18}`} style={{ width: "100%", height: "auto" }}>
      <line x1={x(m.model.kink)} x2={x(m.model.kink)} y1={pad} y2={H - pad} stroke="var(--line-2)" strokeDasharray="3 4" />
      <text x={x(m.model.kink) + 4} y={14} fontSize="11" fill="var(--ink-3)">kink {pct(m.model.kink, 0)}</text>
      <path d={d} fill="none" stroke="var(--ink)" strokeWidth="2" />
      <path d={sup} fill="none" stroke="var(--safe)" strokeWidth="2" />
      <line x1={x(m.utilBps)} x2={x(m.utilBps)} y1={y(m.borrowRateBps)} y2={H - pad} stroke="var(--amber)" strokeWidth="1.5" strokeDasharray="2 3" />
      <circle cx={x(m.utilBps)} cy={y(m.borrowRateBps)} r="4.5" fill="var(--amber)" />
      <text x={pad} y={H + 14} fontSize="11" fill="var(--ink-3)">0%</text>
      <text x={W - pad} y={H + 14} fontSize="11" fill="var(--ink-3)" textAnchor="end">100% utilization</text>
      <text x={x(m.utilBps) + 8} y={y(m.borrowRateBps) - 8} fontSize="11" fill="var(--amber)">now {pct(m.utilBps, 0)}</text>
      <g fontSize="11">
        <rect x={pad} y={pad} width="10" height="2" fill="var(--ink)" /><text x={pad + 14} y={pad + 5} fill="var(--ink-2)">borrow</text>
        <rect x={pad + 66} y={pad} width="10" height="2" fill="var(--safe)" /><text x={pad + 80} y={pad + 5} fill="var(--ink-2)">supply</text>
      </g>
    </svg>
  );
}
