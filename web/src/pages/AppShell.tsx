import { BookOpen, Droplets, Flame, LayoutGrid, LineChart, ShieldAlert } from "lucide-react";
import { useState, type ReactElement } from "react";
import { CHAIN, PATHS, REPO_URL } from "../config";
import { ActionModal, type Mode } from "../components/ActionModal";
import { ThemeButton, WalletButton } from "../components/bits";
import type { Market } from "../lib/gno";
import { useHearth } from "../lib/store";
import { Faucet } from "./Faucet";
import { Markets } from "./Markets";
import { Overview } from "./Overview";
import { Watchtower } from "./Watchtower";

const TABS: { id: string; label: string; icon: ReactElement; title: string }[] = [
  { id: "app", label: "Overview", icon: <LayoutGrid size={21} />, title: "Overview" },
  { id: "app/markets", label: "Markets", icon: <LineChart size={21} />, title: "Markets" },
  { id: "app/watchtower", label: "Watchtower", icon: <ShieldAlert size={21} />, title: "Watchtower" },
  { id: "app/faucet", label: "Faucet", icon: <Droplets size={21} />, title: "Testnet faucet" },
];

export type OpenAction = (m: Market, mode: Mode) => void;

export function AppShell({ route, go, theme, toggleTheme }: { route: string; go: (r: string) => void; theme: "day" | "night"; toggleTheme: () => void }) {
  const { error } = useHearth();
  const [action, setAction] = useState<{ m: Market; mode: Mode } | null>(null);
  const open: OpenAction = (m, mode) => setAction({ m, mode });
  const tab = TABS.find((t) => t.id === route) ?? TABS[0];

  return (
    <div className="shell">
      <aside className="rail">
        <a className="logo" href="#/" aria-label="Hearth home"><Flame size={20} /></a>
        {TABS.map((t) => (
          <button key={t.id} className={t.id === tab.id ? "on" : ""} onClick={() => go(t.id)} aria-label={t.label}>
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
        <div className="spacer" />
        <button onClick={() => window.open(REPO_URL, "_blank")} aria-label="Docs">
          <BookOpen size={20} />
          <span>Docs &amp; source</span>
        </button>
      </aside>
      <div className="main">
        <div className="topbar">
          <h1>{tab.title}</h1>
          <div className="right">
            <a className="chip hide-sm" href={`${CHAIN.gnoweb}/r/${PATHS.pool.split("/r/")[1]}`} target="_blank" rel="noreferrer">
              <span className="dot" /> {CHAIN.chainId}
            </a>
            <ThemeButton theme={theme} toggle={toggleTheme} className="btn btn-ghost btn-sm" />
            <WalletButton />
          </div>
        </div>
        <div className="page">
          {error && <div className="banner">Could not reach the realm: {error}. Retrying…</div>}
          {tab.id === "app" && <Overview open={open} go={go} theme={theme} />}
          {tab.id === "app/markets" && <Markets open={open} />}
          {tab.id === "app/watchtower" && <Watchtower />}
          {tab.id === "app/faucet" && <Faucet />}
        </div>
      </div>
      {action && <ActionModal market={action.m} initial={action.mode} onClose={() => setAction(null)} />}
    </div>
  );
}
