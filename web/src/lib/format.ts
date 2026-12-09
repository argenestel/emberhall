export const PRICE_SCALE = 1e8;

export function usd(v1e8: number, digits = 2): string {
  const v = v1e8 / PRICE_SCALE;
  if (Math.abs(v) >= 1_000_000) return "$" + (v / 1_000_000).toFixed(2) + "M";
  if (Math.abs(v) >= 10_000) return "$" + (v / 1_000).toFixed(1) + "k";
  return "$" + v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function units(amount: number, decimals: number, maxFrac = 4): string {
  const v = amount / 10 ** decimals;
  return v.toLocaleString("en-US", { maximumFractionDigits: maxFrac });
}

export function pct(bps: number, digits = 2): string {
  return (bps / 100).toFixed(digits) + "%";
}

export function hf(h: number): string {
  if (h < 0) return "∞";
  return (h / 10_000).toFixed(2);
}

export function hfTone(h: number): "safe" | "warn" | "danger" {
  if (h < 0 || h >= 15_000) return "safe";
  if (h >= 11_000) return "warn";
  return "danger";
}

export function short(addr: string): string {
  return addr.length > 14 ? addr.slice(0, 7) + "…" + addr.slice(-4) : addr;
}

export function ago(unix: number): string {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - unix));
  if (s < 60) return s + "s ago";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return Math.floor(s / 86400) + "d ago";
}

export function clock(unix: number): string {
  return new Date(unix * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** Parses a decimal string to base units (no float rounding). */
export function toBase(input: string, decimals: number): number {
  const s = input.trim();
  if (!/^\d*\.?\d*$/.test(s) || s === "" || s === ".") return 0;
  const [w, f = ""] = s.split(".");
  const frac = (f + "0".repeat(decimals)).slice(0, decimals);
  return Number(BigInt(w || "0") * BigInt(10) ** BigInt(decimals) + BigInt(frac || "0"));
}

export function fromBase(amount: number, decimals: number): string {
  const s = (amount / 10 ** decimals).toFixed(decimals);
  return s.replace(/\.?0+$/, "");
}
