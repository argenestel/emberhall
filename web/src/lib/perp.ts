import { CHAIN, PATHS, PERP_META } from "../config";
import { qeval, qevalJSON } from "./gno";

export const USD = 1e6;

export interface PerpMarket {
  symbol: string;
  name: string;
  oracleKey: string;
  price: number; // 1e8
  priceAt: number;
  maxLeverage: number;
  maintenanceBps: number;
  feeBps: number;
  spreadBps: number;
  oiCap: number;
  longSize: number;
  shortSize: number;
  fundingBpsDay: number;
  fundingIndex: number;
  volume: number;
  trades: number;
  paused: boolean;
}

export interface PerpPosition {
  id: number;
  owner: string;
  market: string;
  long: boolean;
  size: number;
  qty: number;
  margin: number;
  entryPrice: number;
  markPrice: number;
  pnl: number;
  funding: number;
  equity: number;
  liqPrice: number;
  liquidatable: boolean;
  takeProfit: number;
  stopLoss: number;
  trigger: string;
  openedAt: number;
}

export interface Fill {
  time: number;
  market: string;
  kind: "open" | "close" | "liquidate" | "tp" | "sl";
  long: boolean;
  size: number;
  price: number;
  trader: string;
  pnl: number;
}

export interface VaultView {
  cash: number;
  nav: number;
  totalShares: number;
  feesEarned: number;
  reserved: number;
  traderPnl: number;
  totalMargin: number;
  openPositions: number;
  lpShares: number;
  lpValue: number;
  traders: number;
}

export interface LeaderRow {
  trader: string;
  pnl: number;
  volume: number;
  trades: number;
  liquidated: number;
}

const NOBODY = "g1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq"; // zero-ish address for views without a wallet

const MARKET_ORDER = ["GNOT", "BTC", "ETH", "HLUM"];

export const perp = {
  // paused markets are retired (SOL); GNOT, the gno.land token, leads
  markets: () => qevalJSON<PerpMarket[]>(PATHS.perp, "MarketsJSON()").then((ms) =>
    ms.filter((m) => !m.paused)
      .map((m) => ({ ...m, name: m.symbol === "GNOT" ? "gno.land" : m.name.replace(/^Hearth /, "") }))
      .sort((a, b) => MARKET_ORDER.indexOf(a.symbol) - MARKET_ORDER.indexOf(b.symbol))),
  positions: (addr: string) => qevalJSON<PerpPosition[]>(PATHS.perp, `PositionsJSON("${addr}")`),
  open: () => qevalJSON<PerpPosition[]>(PATHS.perp, "OpenPositionsJSON(0, 200)"),
  fills: (n = 120) => qevalJSON<Fill[]>(PATHS.perp, `TradesJSON(${n})`),
  vault: (addr?: string | null) => qevalJSON<VaultView>(PATHS.perp, `VaultJSON("${addr || NOBODY}")`),
  leaderboard: (n = 30) => qevalJSON<LeaderRow[]>(PATHS.perp, `LeaderboardJSON(${n})`),
  address: async () => {
    const m = (await qeval(PATHS.perp, "PerpAddress()")).match(/(g1[0-9a-z]{38})/);
    if (!m) throw new Error("no perp address");
    return m[1];
  },
};

// ---------- position math (mirrors perp.gno) ----------

export function liqPriceFor(long: boolean, entry: number, size: number, margin: number, mmBps: number): number {
  const qty = (size * 1e8) / entry;
  const mm = (size * mmBps) / 10_000;
  const num = long ? size + mm - margin : margin + size - mm;
  return num > 0 ? (num * 1e8) / qty : 0;
}

export function execPrice(m: PerpMarket, long: boolean): number {
  return long ? m.price * (1 + m.spreadBps / 10_000) : m.price * (1 - m.spreadBps / 10_000);
}

// ---------- chart data ----------

export interface Candle {
  time: number; // unix seconds, bucket start
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface PricePoint {
  time: number;
  price: number; // dollars
}

async function gql<T>(query: string): Promise<T> {
  const res = await fetch(CHAIN.indexer, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const body = await res.json();
  if (body.errors?.length) throw new Error(body.errors[0].message);
  return body.data as T;
}

interface HeightTime {
  height: number;
  time: number;
}

let anchor: { a: HeightTime; b: HeightTime; at: number } | null = null;

async function blockTime(height: number): Promise<number> {
  const d = await gql<{ getBlocks: { height: number; time: string }[] }>(
    `{ getBlocks(where: {height: {eq: ${height}}}, limit: 1) { height time } }`,
  );
  const b = d.getBlocks[0];
  if (!b) throw new Error("block not indexed");
  return Math.floor(new Date(b.time).getTime() / 1000);
}

/** Maps block heights to unix time by interpolating between two known blocks. */
async function heightToTime(heights: number[]): Promise<(h: number) => number> {
  if (!heights.length) return () => Date.now() / 1000;
  const lo = Math.min(...heights);
  const hi = Math.max(...heights);
  if (!anchor || Date.now() - anchor.at > 120_000 || lo < anchor.a.height - 50_000) {
    const [ta, tb] = await Promise.all([blockTime(lo), blockTime(hi)]);
    anchor = { a: { height: lo, time: ta }, b: { height: hi, time: tb }, at: Date.now() };
  }
  const { a, b } = anchor;
  const rate = b.height > a.height ? (b.time - a.time) / (b.height - a.height) : 5;
  return (h) => a.time + (h - a.height) * rate;
}

/** On-chain oracle prices for one key, oldest first. */
export async function oracleHistory(oracleKey: string, limit = 400): Promise<PricePoint[]> {
  const d = await gql<{ getTransactions: { block_height: number; response: { events: { type?: string; attrs?: { key: string; value: string }[] }[] } }[] }>(
    `{ getTransactions(where: {success: {eq: true}, response: {events: {GnoEvent: {type: {eq: "PriceSet"}, pkg_path: {eq: "${PATHS.oracle}"}}}}}, order: {heightAndIndex: DESC}, limit: ${limit}) { block_height response { events { ... on GnoEvent { type attrs { key value } } } } } }`,
  );
  const rows: { h: number; p: number }[] = [];
  for (const tx of d.getTransactions) {
    for (const ev of tx.response.events) {
      if (ev.type !== "PriceSet" || !ev.attrs) continue;
      const key = ev.attrs.find((a) => a.key === "key")?.value;
      const price = ev.attrs.find((a) => a.key === "price")?.value;
      if (key === oracleKey && price) rows.push({ h: tx.block_height, p: Number(price) / 1e8 });
    }
  }
  const toTime = await heightToTime(rows.map((r) => r.h));
  return rows.map((r) => ({ time: Math.floor(toTime(r.h)), price: r.p })).sort((x, y) => x.time - y.time);
}

/** Candles from a public exchange (Coinbase) for markets that trade there. */
export async function indexCandles(product: string, granularity: number): Promise<Candle[]> {
  const res = await fetch(`https://api.exchange.coinbase.com/products/${product}/candles?granularity=${granularity}`);
  if (!res.ok) throw new Error("index candles unavailable");
  const rows: number[][] = await res.json();
  return rows
    .map(([t, low, high, open, close]) => ({ time: t, open, high, low, close }))
    .sort((a, b) => a.time - b.time);
}

/** Buckets price points into candles; gaps carry the previous close forward. */
export function toCandles(points: PricePoint[], granularity: number, until = Date.now() / 1000): Candle[] {
  if (!points.length) return [];
  const out: Candle[] = [];
  let i = 0;
  let last = points[0].price;
  const start = Math.floor(points[0].time / granularity) * granularity;
  const end = Math.floor(until / granularity) * granularity;
  for (let t = start; t <= end; t += granularity) {
    let o = last, h = last, l = last, c = last;
    let first = true;
    while (i < points.length && points[i].time < t + granularity) {
      const p = points[i].price;
      if (first) { o = last; h = Math.max(last, p); l = Math.min(last, p); first = false; }
      h = Math.max(h, p);
      l = Math.min(l, p);
      c = p;
      last = p;
      i++;
    }
    out.push({ time: t, open: o, high: h, low: l, close: c });
  }
  return out.slice(-400);
}

/** GNOT is not on Coinbase: build candles from CoinGecko's price series (5-minute points for a day, hourly for a week). */
export async function geckoCandles(id: string, granularity: number): Promise<Candle[]> {
  const days = granularity >= 3600 ? 7 : 1;
  const res = await fetch(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=${days}`);
  if (!res.ok) throw new Error("index candles unavailable");
  const { prices } = (await res.json()) as { prices: [number, number][] };
  const g = Math.max(granularity, days === 1 ? 300 : 3600);
  const out = new Map<number, Candle>();
  for (const [ms, p] of prices) {
    const t = Math.floor(ms / 1000 / g) * g;
    const c = out.get(t);
    if (!c) out.set(t, { time: t, open: p, high: p, low: p, close: p });
    else { c.high = Math.max(c.high, p); c.low = Math.min(c.low, p); c.close = p; }
  }
  const candles = [...out.values()].sort((a, b) => a.time - b.time);
  // open each candle at the previous close so the series reads as continuous
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    c.open = candles[i - 1].close;
    c.high = Math.max(c.high, c.open);
    c.low = Math.min(c.low, c.open);
  }
  return candles;
}

export async function chartData(symbol: string, granularity: number): Promise<{ candles: Candle[]; source: string; mark: PricePoint[] }> {
  const meta = PERP_META[symbol];
  const markP = oracleHistory(meta.oracleKey).catch(() => [] as PricePoint[]);
  if (meta.coinbase) {
    try {
      const [candles, mark] = await Promise.all([indexCandles(meta.coinbase, granularity), markP]);
      return { candles, source: "Index: Coinbase " + meta.coinbase, mark };
    } catch {
      /* fall through to oracle candles */
    }
  }
  if (meta.coingecko) {
    try {
      const [candles, mark] = await Promise.all([geckoCandles(meta.coingecko, granularity), markP]);
      return { candles, source: "Index: CoinGecko GNOT-USD", mark };
    } catch {
      /* fall through to oracle candles */
    }
  }
  const mark = await markP;
  return { candles: toCandles(mark, granularity), source: "Emberhall oracle", mark };
}
