import { CHAIN, PATHS } from "../config";

// ---------- low level RPC ----------

let rpcId = 0;

async function abciQuery(path: string, data: string): Promise<string> {
  const res = await fetch(CHAIN.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: ++rpcId,
      method: "abci_query",
      params: { path, data: btoa(unescape(encodeURIComponent(data))) },
    }),
  });
  const body = await res.json();
  const resp = body?.result?.response;
  const err = resp?.ResponseBase?.Error;
  const raw = resp?.ResponseBase?.Data;
  if (err) {
    const log = resp?.ResponseBase?.Log || "query failed";
    throw new Error(String(log).split("\n")[0]);
  }
  if (raw == null) return "";
  return decodeURIComponent(escape(atob(raw)));
}

/** Evaluate a read-only expression such as `pkg.Func("arg")`. Returns the raw `(value type)` string. */
export async function qeval(pkgPath: string, expr: string): Promise<string> {
  return abciQuery("vm/qeval", `${pkgPath}.${expr}`);
}

/** Unwraps `("..." string)` into the Go string value. */
export function parseString(raw: string): string {
  const m = raw.match(/^\("([\s\S]*)" string\)\s*$/);
  if (!m) throw new Error("unexpected qeval result: " + raw.slice(0, 80));
  return JSON.parse('"' + m[1].replace(/\\x([0-9a-fA-F]{2})/g, "\\u00$1") + '"');
}

/** Unwraps `(123 int64)` into a number. */
export function parseInt64(raw: string): number {
  const m = raw.match(/^\((-?\d+) \w+\)/);
  if (!m) throw new Error("unexpected qeval result: " + raw.slice(0, 80));
  return Number(m[1]);
}

export async function qevalJSON<T>(pkgPath: string, expr: string): Promise<T> {
  return JSON.parse(parseString(await qeval(pkgPath, expr))) as T;
}

export async function render(pkgPath: string, path = ""): Promise<string> {
  return abciQuery("vm/qrender", `${pkgPath}:${path}`);
}

export async function ugnotBalance(addr: string): Promise<number> {
  const raw = await abciQuery(`bank/balances/${addr}`, "");
  const s = raw.replace(/"/g, "");
  const m = s.match(/(\d+)ugnot/);
  return m ? Number(m[1]) : 0;
}

export async function grc20Balance(tokenRealm: string, addr: string): Promise<number> {
  return parseInt64(await qeval(tokenRealm, `BalanceOf("${addr}")`));
}

export async function grc20Allowance(tokenRealm: string, owner: string, spender: string): Promise<number> {
  return parseInt64(await qeval(tokenRealm, `Allowance("${owner}", "${spender}")`));
}

// ---------- typed views of the pool ----------

export interface Market {
  id: number;
  key: string;
  name: string;
  symbol: string;
  decimals: number;
  native: boolean;
  price: number;
  priceUpdatedAt: number;
  cash: number;
  totalSupply: number;
  totalBorrows: number;
  reserves: number;
  utilBps: number;
  borrowRateBps: number;
  supplyRateBps: number;
  collateralFactorBps: number;
  liqThresholdBps: number;
  liqBonusBps: number;
  reserveFactorBps: number;
  supplyCap: number;
  borrowCap: number;
  paused: boolean;
  model: { base: number; slope1: number; slope2: number; kink: number };
}

export interface Position {
  key: string;
  symbol: string;
  supplied: number;
  borrowed: number;
  maxWithdraw: number;
  maxBorrow: number;
}

export interface AccountView {
  address: string;
  collateral: number;
  borrowLimit: number;
  liqThreshold: number;
  debt: number;
  healthFactor: number; // 1e4 scale, -1 = no debt
  txs: number;
  positions: Position[];
}

export interface Stats {
  users: number;
  txs: number;
  supplied: number;
  borrowed: number;
  markets: number;
  maxPriceAge: number;
}

export interface Activity {
  time: number;
  kind: string;
  user: string;
  symbol: string;
  amount: number;
}

export interface RiskRow {
  address: string;
  healthFactor: number;
  debt: number;
  collateral: number;
}

export const pool = {
  // token names on chain predate the Emberhall name; show them without the old prefix
  markets: () => qevalJSON<Market[]>(PATHS.pool, "MarketsJSON()").then((ms) => ms.map((m) => ({ ...m, name: m.name.replace(/^Hearth /, "") }))),
  account: (addr: string) => qevalJSON<AccountView>(PATHS.pool, `AccountJSON("${addr}")`),
  stats: () => qevalJSON<Stats>(PATHS.pool, "StatsJSON()"),
  activity: () => qevalJSON<Activity[]>(PATHS.pool, "ActivityJSON()"),
  atRisk: (n = 25) => qevalJSON<RiskRow[]>(PATHS.pool, `AtRiskJSON(${n})`),
  address: async () => {
    const raw = await qeval(PATHS.pool, "PoolAddress()");
    const m = raw.match(/(g1[0-9a-z]{38})/);
    if (!m) throw new Error("no pool address");
    return m[1];
  },
};

export const oracle = {
  history: (key: string) => qevalJSON<[number, number][]>(PATHS.oracle, `HistoryJSON("${key}")`),
};
