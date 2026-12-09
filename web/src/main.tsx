import "@fontsource-variable/schibsted-grotesk";
import "@fontsource/im-fell-english";
import "@fontsource/im-fell-english/400-italic.css";
import "./styles.css";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Toasts, useTheme } from "./components/bits";
import { HearthProvider } from "./lib/store";
import { EmberLayer } from "./components/motion";
import { Shell } from "./components/Shell";
import { Faucet } from "./pages/Faucet";
import { Landing } from "./pages/Landing";
import { Leaderboard } from "./pages/Leaderboard";
import { Lend } from "./pages/Lend";
import { Liquidations } from "./pages/Liquidations";
import { Trade } from "./pages/Trade";
import { Vault } from "./pages/Vault";

const LEGACY: Record<string, string> = { app: "trade", "app/markets": "lend", "app/watchtower": "liquidations", "app/faucet": "faucet" };

function useRoute(): [string, (r: string) => void] {
  const read = () => window.location.hash.replace(/^#\/?/, "");
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const go = (r: string) => {
    window.location.hash = "/" + r;
    window.scrollTo({ top: 0 });
  };
  return [route, go];
}

function App() {
  const [route, go] = useRoute();
  const [theme, toggle] = useTheme();
  useEffect(() => {
    if (LEGACY[route]) go(LEGACY[route]);
  }, [route]);
  const [section, arg] = route.split("/");
  let page = null;
  if (section === "trade") page = <Trade symbol={(arg || "BTC").toUpperCase()} go={go} theme={theme} />;
  else if (section === "lend") page = <Lend />;
  else if (section === "vault") page = <Vault />;
  else if (section === "leaderboard") page = <Leaderboard />;
  else if (section === "liquidations") page = <Liquidations />;
  else if (section === "faucet") page = <Faucet />;
  return (
    <HearthProvider>
      {page ? <Shell route={route} go={go} theme={theme} toggleTheme={toggle}>{page}</Shell> : <Landing theme={theme} toggleTheme={toggle} go={go} />}
      <Toasts />
      <EmberLayer />
    </HearthProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
