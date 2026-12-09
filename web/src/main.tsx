import "@fontsource-variable/instrument-sans";
import "@fontsource/instrument-serif";
import "@fontsource/instrument-serif/400-italic.css";
import "./styles.css";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Toasts, useTheme } from "./components/bits";
import { HearthProvider } from "./lib/store";
import { AppShell } from "./pages/AppShell";
import { Landing } from "./pages/Landing";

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
  const inApp = route.startsWith("app");
  return (
    <HearthProvider>
      {inApp ? <AppShell route={route} go={go} theme={theme} toggleTheme={toggle} /> : <Landing theme={theme} toggleTheme={toggle} go={go} />}
      <Toasts />
    </HearthProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
