import { Moon, Sun, Wallet, X } from "lucide-react";
import { useEffect, useState } from "react";
import { hf, hfTone, short } from "../lib/format";
import { useHearth } from "../lib/store";

const TOKEN_COLORS: Record<string, [string, string]> = {
  GNOT: ["#1c1a17", "#f0a64a"],
  HUSD: ["#21614a", "#e9f5ee"],
  HLUM: ["#383c86", "#e7d9ff"],
  BTC: ["#3a2611", "#f2a650"],
  ETH: ["#24294a", "#b7c0ff"],
  SOL: ["#123a36", "#7fd8c4"],
};
const GLYPH: Record<string, string> = { BTC: "₿", ETH: "Ξ", SOL: "◎" };

export function TokenIcon({ symbol, size = 34 }: { symbol: string; size?: number }) {
  const [bg, fg] = TOKEN_COLORS[symbol] ?? ["#6b6b6b", "#fff"];
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden>
      <rect width="34" height="34" rx="17" fill={bg} />
      {symbol === "GNOT" ? (
        <path d="M17 8c2.6 3.4 5.3 5.6 5.3 9.6a5.3 5.3 0 0 1-10.6 0c0-2.3 1.1-3.8 2.3-4.9.3 1.7 1 2.6 2.1 3-.5-2.6.2-5.2.9-7.7Z" fill={fg} />
      ) : symbol === "HUSD" ? (
        <text x="17" y="23" textAnchor="middle" fontSize="17" fontWeight="700" fill={fg} fontFamily="Georgia, serif">$</text>
      ) : symbol === "HLUM" ? (
        <g fill={fg}>
          <circle cx="17" cy="17" r="5" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <rect key={a} x="16.2" y="6" width="1.6" height="4" rx="0.8" transform={`rotate(${a} 17 17)`} />
          ))}
        </g>
      ) : GLYPH[symbol] ? (
        <text x="17" y="23.5" textAnchor="middle" fontSize="18" fontWeight="600" fill={fg} fontFamily="system-ui, sans-serif">{GLYPH[symbol]}</text>
      ) : (
        <text x="17" y="22" textAnchor="middle" fontSize="13" fontWeight="700" fill={fg}>{symbol.slice(0, 2)}</text>
      )}
    </svg>
  );
}

export function Sparkline({ points, width = 120, height = 34, stroke = "var(--amber)" }: { points: number[]; width?: number; height?: number; stroke?: string }) {
  if (points.length < 2) return <svg width={width} height={height} className="spark" />;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const d = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${((i / (points.length - 1)) * width).toFixed(1)},${(height - 3 - ((p - min) / span) * (height - 6)).toFixed(1)}`)
    .join(" ");
  return (
    <svg width={width} height={height} className="spark" aria-hidden>
      <path d={d} fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function HealthGauge({ value }: { value: number }) {
  // value: 1e4-scaled HF, -1 = no debt. Gauge spans 1.0 .. 3.0
  const tone = hfTone(value);
  const v = value < 0 ? 3 : Math.min(3, Math.max(0.5, value / 10_000));
  const t = (v - 0.5) / 2.5;
  const angle = Math.PI * (1 - t);
  const r = 80;
  const cx = 90;
  const cy = 92;
  const x = cx + r * Math.cos(angle);
  const y = cy - r * Math.sin(angle);
  const color = tone === "safe" ? "var(--safe)" : tone === "warn" ? "var(--warn)" : "var(--danger)";
  return (
    <div className="gauge">
      <svg viewBox="0 0 180 100">
        <path d={`M10,92 A80,80 0 0 1 170,92`} fill="none" stroke="var(--surface-2)" strokeWidth="12" strokeLinecap="round" />
        <path d={`M10,92 A80,80 0 0 1 ${x.toFixed(1)},${y.toFixed(1)}`} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" />
        <circle cx={x} cy={y} r="7" fill="var(--surface)" stroke={color} strokeWidth="3" />
      </svg>
      <div className="v" style={{ color }}>{hf(value)}</div>
    </div>
  );
}

export function HealthChip({ value }: { value: number }) {
  const tone = hfTone(value);
  return <span className={`chip ${tone}`}>HF {hf(value)}</span>;
}

export function useTheme(): ["day" | "night", () => void] {
  const [theme, setTheme] = useState<"day" | "night">(() => (localStorage.getItem("hearth:theme") as any) || "night");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("hearth:theme", theme);
  }, [theme]);
  return [theme, () => setTheme((t) => (t === "day" ? "night" : "day"))];
}

export function ThemeButton({ theme, toggle, className = "icon-btn" }: { theme: string; toggle: () => void; className?: string }) {
  return (
    <button className={className} onClick={toggle} aria-label="Toggle day and night">
      {theme === "night" ? <Sun size={15} /> : <Moon size={15} />}
    </button>
  );
}

export function WalletButton() {
  const { address, connect, disconnect, adena } = useHearth();
  if (address) {
    return (
      <button className="btn btn-ghost btn-sm" onClick={disconnect} title="Disconnect wallet">
        <span className="dot" /> <span className="mono">{short(address)}</span>
      </button>
    );
  }
  return (
    <button className="btn btn-ember btn-sm" onClick={connect} title={adena ? "Connect Adena" : "Install Adena from adena.app"}>
      <Wallet size={15} /> {adena ? "Connect wallet" : "Get Adena"}
    </button>
  );
}

export function Toasts() {
  const { toasts, dismiss } = useHearth();
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`}>
          <div className="row">
            <b>{t.title}</b>
            <button onClick={() => dismiss(t.id)} style={{ border: 0, background: "none", color: "var(--ink-3)" }} aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
          {t.body && <p>{t.body}</p>}
        </div>
      ))}
    </div>
  );
}
