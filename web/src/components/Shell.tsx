import type { ReactNode } from "react";
import { CHAIN, REPO_URL } from "../config";
import { ago } from "../lib/format";
import { useHearth } from "../lib/store";
import { ThemeButton, WalletButton } from "./bits";

export const NAV = [
  { route: "trade", label: "Trade" },
  { route: "lend", label: "Lend & borrow" },
  { route: "vault", label: "Vault" },
  { route: "leaderboard", label: "Leaderboard" },
  { route: "liquidations", label: "Liquidations" },
  { route: "faucet", label: "Faucet" },
];

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--ember)" />
      <path d="M16 6.5c2.9 3.7 6 6.2 6 10.6a6 6 0 0 1-12 0c0-2.6 1.3-4.3 2.6-5.5.4 1.9 1.1 2.9 2.4 3.4-.6-2.9.2-5.8 1-8.5Z" fill="var(--ember-ink)" />
    </svg>
  );
}

export function Shell({ route, go, theme, toggleTheme, children }: {
  route: string; go: (r: string) => void; theme: string; toggleTheme: () => void; children: ReactNode;
}) {
  const section = route.split("/")[0];
  const links = NAV.map((n) => (
    <a key={n.route} href={`#/${n.route}`} className={section === n.route ? "on" : ""} aria-current={section === n.route ? "page" : undefined}>
      {n.label}
    </a>
  ));
  return (
    <div className="app">
      <div className="backdrop" aria-hidden>
        <img src={theme === "day" ? "art/hero-day.webp" : "art/hero-night.webp"} alt="" />
        <div className="moonlight" />
        <div className="fire" />
      </div>
      <div>
        <header className="topbar">
          <a className="brand" href="#/" onClick={(e) => { e.preventDefault(); go(""); }}>
            <Logo /> <span className="fell">Emberhall</span>
          </a>
          <nav className="nav" aria-label="Main">{links}</nav>
          <div className="top-right">
            <span className="netpill"><span className="dot live" /> {CHAIN.chainId}</span>
            <ThemeButton theme={theme} toggle={toggleTheme} />
            <WalletButton />
          </div>
        </header>
        <nav className="mobile-nav" aria-label="Main">{links}</nav>
      </div>
      <main>{children}</main>
      <StatusBar />
    </div>
  );
}

function StatusBar() {
  const { perpMarkets, fills, error, lastUpdate } = useHearth();
  const oracleAt = perpMarkets.length ? Math.min(...perpMarkets.map((m) => m.priceAt)) : 0;
  const oracleAge = oracleAt ? Date.now() / 1000 - oracleAt : Infinity;
  const lastFill = fills[0]?.time;
  return (
    <footer className="statusbar">
      <span title="Oldest price among perp markets. Trading stops if a price is older than 20 minutes.">
        <span className={`dot ${oracleAge < 900 ? "" : oracleAge < 1200 ? "warn" : "off"}`} />
        Oracle {oracleAt ? ago(oracleAt) : "…"}
      </span>
      <span><span className={`dot ${lastFill ? "" : "warn"}`} /> Last fill {lastFill ? ago(lastFill) : "none yet"}</span>
      <span><span className={`dot ${error ? "off" : ""}`} /> {error ? "RPC error: " + error.slice(0, 60) : `Chain read ${lastUpdate ? ago(lastUpdate / 1000) : "…"}`}</span>
      <span className="grow" />
      <a href={REPO_URL} target="_blank" rel="noreferrer">Source</a>
      <a href={`${CHAIN.gnoweb}/r/${"g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf"}/hearth/perp`} target="_blank" rel="noreferrer">Realm on gnoweb</a>
    </footer>
  );
}
