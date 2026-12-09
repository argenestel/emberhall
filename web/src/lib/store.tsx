import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NATIVE_KEY, tokenRealm } from "../config";
import { connect as adenaConnect, currentAddress, hasAdena } from "./adena";
import { grc20Balance, pool, ugnotBalance, type AccountView, type Activity, type Market, type RiskRow, type Stats } from "./gno";

export interface Toast {
  id: number;
  tone: "ok" | "err" | "info";
  title: string;
  body?: string;
}

interface HearthState {
  loading: boolean;
  error: string | null;
  markets: Market[];
  stats: Stats | null;
  activity: Activity[];
  atRisk: RiskRow[];
  poolAddress: string | null;
  address: string | null;
  account: AccountView | null;
  wallet: Record<string, number>; // market key -> wallet balance (base units)
  adena: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  refresh: () => Promise<void>;
  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => void;
  dismiss: (id: number) => void;
}

const Ctx = createContext<HearthState | null>(null);

export function HearthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [atRisk, setAtRisk] = useState<RiskRow[]>([]);
  const [poolAddress, setPoolAddress] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [account, setAccount] = useState<AccountView | null>(null);
  const [wallet, setWallet] = useState<Record<string, number>>({});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = ++toastId.current;
    setToasts((ts) => [...ts, { ...t, id }]);
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), t.tone === "err" ? 9000 : 5000);
  }, []);
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);

  const refresh = useCallback(async () => {
    try {
      const [ms, st, act, risk] = await Promise.all([pool.markets(), pool.stats(), pool.activity(), pool.atRisk(25)]);
      setMarkets(ms);
      setStats(st);
      setActivity(act);
      setAtRisk(risk);
      setError(null);
      if (!poolAddress) pool.address().then(setPoolAddress).catch(() => {});
      if (address) {
        const [acc, ...bals] = await Promise.all([
          pool.account(address),
          ...ms.map((m) => {
            if (m.key === NATIVE_KEY) return ugnotBalance(address);
            const realm = tokenRealm(m.key);
            return realm ? grc20Balance(realm, address) : Promise.resolve(0);
          }),
        ]);
        setAccount(acc as AccountView);
        const w: Record<string, number> = {};
        ms.forEach((m, i) => (w[m.key] = bals[i] as number));
        setWallet(w);
      }
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setLoading(false);
    }
  }, [address, poolAddress]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 8000);
    return () => clearInterval(t);
  }, [refresh]);

  // reconnect silently if the site was already authorized
  useEffect(() => {
    if (localStorage.getItem("hearth:connected") !== "1") return;
    const tryIt = () => currentAddress().then((a) => a && setAddress(a));
    if (hasAdena()) tryIt();
    else setTimeout(tryIt, 600);
  }, []);

  const connect = useCallback(async () => {
    try {
      const a = await adenaConnect();
      setAddress(a);
      localStorage.setItem("hearth:connected", "1");
    } catch (e: any) {
      toast({ tone: "err", title: "Wallet", body: e?.message ?? String(e) });
    }
  }, [toast]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setAccount(null);
    setWallet({});
    localStorage.removeItem("hearth:connected");
  }, []);

  const value = useMemo<HearthState>(
    () => ({
      loading, error, markets, stats, activity, atRisk, poolAddress, address, account, wallet,
      adena: hasAdena(), connect, disconnect, refresh, toasts, toast, dismiss,
    }),
    [loading, error, markets, stats, activity, atRisk, poolAddress, address, account, wallet, connect, disconnect, refresh, toasts, toast, dismiss],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useHearth(): HearthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useHearth outside provider");
  return v;
}
