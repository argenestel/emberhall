import { useEffect, useMemo, useRef, useState } from "react";
import { CHAIN, PERP_META, REPO_URL } from "../config";
import { TokenIcon, ThemeButton, WalletButton } from "../components/bits";
import { Roll, sparks, useAmbientSparks } from "../components/motion";
import { Logo, NAV } from "../components/Shell";
import { ago } from "../lib/format";
import { chartData, liqPriceFor, type Fill, type PerpMarket } from "../lib/perp";
import { useHearth } from "../lib/store";
import { money, px, who } from "./Trade";

const NS = "g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf";

function fillLabel(f: Fill) {
  const verb = f.kind === "open" ? (f.long ? "longs" : "shorts") : f.kind === "liquidate" ? "is liquidated on" : f.kind === "tp" ? "takes profit on" : f.kind === "sl" ? "is stopped out of" : "closes";
  return `${who(f.trader).replace(" (bot)", "")} ${verb} ${f.market} · $${money(f.size, 0)}`;
}

/** Adds .in to elements with .reveal as they scroll into view. */
function useReveal() {
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add("in")), { threshold: 0.15 });
    document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
    return () => io.disconnect();
  });
}

export function Landing({ theme, toggleTheme, go }: { theme: string; toggleTheme: () => void; go: (r: string) => void }) {
  const { perpMarkets, fills, vault, markets } = useHearth();
  const fire = useRef<HTMLDivElement>(null);
  const night = theme !== "day";
  useAmbientSparks(fire, 5, night);
  useReveal();

  // Each real fill rises from the fire as a labelled spark: the newest few on arrival, then every new one.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!fills.length || !fire.current) return;
    const key = (f: Fill) => `${f.time}${f.trader}${f.size}${f.kind}`;
    let batch: Fill[];
    if (!seen.current) {
      seen.current = new Set(fills.map(key));
      batch = fills.slice(0, 5).reverse();
    } else {
      batch = fills.filter((f) => !seen.current!.has(key(f))).reverse();
      batch.forEach((f) => seen.current!.add(key(f)));
    }
    const timers = batch.map((f, i) => setTimeout(() => {
      const r = fire.current?.getBoundingClientRect();
      if (!r || r.bottom < 0) return;
      const buy = (f.kind === "open") === f.long;
      sparks({
        x: r.left + r.width * (0.3 + Math.random() * 0.4), y: r.top + r.height * 0.6,
        n: f.kind === "liquidate" ? 60 : 14, spread: r.width * 0.5, power: 1.1,
        tone: f.kind === "liquidate" ? "ember" : buy ? "long" : "short", label: fillLabel(f),
      });
    }, 900 + i * 1700));
    void timers; // not cancelled: StrictMode re-runs effects and would drop the opening sparks
  }, [fills]);

  const volume = perpMarkets.reduce((s, m) => s + m.volume, 0);
  const lent = markets.reduce((s, m) => s + (m.totalSupply * m.price) / 10 ** m.decimals, 0) / 1e8;

  return (
    <div className="landing">
      <header className="l-top">
        <a className="brand" href="#/"><Logo size={28} /><span className="fell" style={{ fontSize: 27 }}>Emberhall</span></a>
        <nav className="nav" aria-label="Main">{NAV.slice(0, 5).map((n) => <a key={n.route} href={`#/${n.route}`}>{n.label}</a>)}</nav>
        <div className="top-right">
          <ThemeButton theme={theme} toggle={toggleTheme} className="icon-btn" />
          <WalletButton />
        </div>
      </header>

      <section className="hero">
        <img src={night ? "art/hero-night.webp" : "art/hero-day.webp"} alt="A stone tavern at night, its hearth burning beside a set of brass scales" />
        {night && (
          <>
            <div className="lamp" style={{ left: "41.5%", top: "28%", width: 90, height: 90, animationDelay: "-1.1s" }} />
            <div className="lamp" style={{ left: "60.5%", top: "21%", width: 80, height: 80, animationDelay: "-2.3s" }} />
            <div className="lamp" style={{ left: "78%", top: "7%", width: 120, height: 120 }} />
          </>
        )}
        <div ref={fire} className="hearthfire" style={{ left: "85.5%", top: "47%", width: "7%", height: "8%" }} />
        <div className="hero-copy">
          <h1><span>Every trade</span><span>is a spark.</span></h1>
          <p className="lede">
            Emberhall is a perpetuals exchange and a lending market written in Gno, running on the gno.land testnet.
            The sparks rising from the fire are real fills, read from the chain as they land.
          </p>
          <div className="ctas">
            <button className="btn btn-ember btn-lg" onClick={() => go("trade/BTC")}>Open the terminal</button>
            <a className="link" href="#/lend">or lend for interest</a>
          </div>
        </div>
        <div className="hero-tick">
          <span className="dot live" /> {CHAIN.chainId} · {fills[0] ? `last fill ${ago(fills[0].time)}` : "reading the chain"} · ${money(volume, 0)} traded · ${lent.toLocaleString("en-US", { maximumFractionDigits: 0 })} lent
        </div>
      </section>

      <section className="l-section">
        <div className="reveal">
          <h2>Tonight's board</h2>
          <p className="sub">Five markets, priced by the Emberhall oracle and refreshed from the chain every few seconds. Pick one to open the terminal.</p>
        </div>
        <Board markets={perpMarkets} go={go} />
      </section>

      <section className="l-section">
        <Explainer markets={perpMarkets} />
      </section>

      <section className="l-section reveal">
        <h2>Under the hood</h2>
        <p className="sub">Emberhall is six Gno packages and a small bot server. Every number on this page comes from one of them.</p>
        <div className="under">
          <div>
            <h4>The perp realm</h4>
            <p>Positions, open interest, funding and the vault's <b className="num">${money(vault?.nav ?? 0, 0)}</b> of liquidity live in one realm. Liquidations and take-profit fills are open to anyone.</p>
            <a className="link" href={`${CHAIN.gnoweb}/r/${NS}/hearth/perp`} target="_blank" rel="noreferrer">Read it on gnoweb</a>
          </div>
          <div>
            <h4>The lending pool</h4>
            <p>A Compound-style money market for GNOT and GRC20 tokens, with kinked rate curves and health-factor liquidations, built on a reusable math package.</p>
            <a className="link" href={`${CHAIN.gnoweb}/r/${NS}/hearth/pool`} target="_blank" rel="noreferrer">Read it on gnoweb</a>
          </div>
          <div>
            <h4>The night shift</h4>
            <p>A feeder publishes real BTC, ETH, SOL and GNOT prices, a keeper liquidates and fills orders, and four labelled bots trade so the board is never empty.</p>
            <a className="link" href={REPO_URL} target="_blank" rel="noreferrer">Read the source</a>
          </div>
        </div>
      </section>

      <footer className="l-foot">
        <span>Emberhall on gno.land {CHAIN.chainId}. Test tokens only.</span>
        <span style={{ display: "flex", gap: 18 }}>
          <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
          <a href="#/faucet">Faucet</a>
          <a href="#/leaderboard">Leaderboard</a>
        </span>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Spark({ points, up }: { points: number[]; up: boolean }) {
  if (points.length < 2) return <span className="faint" style={{ fontSize: 12 }}>Chart fills in as the oracle publishes</span>;
  const w = 300, h = 44;
  const min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * w, h - 4 - ((p - min) / span) * (h - 8)]);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const color = up ? "var(--moss)" : "var(--rust)";
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" width="100%" height={h} aria-hidden>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={color} opacity="0.08" />
      <path className="line" d={d} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Board({ markets, go }: { markets: PerpMarket[]; go: (r: string) => void }) {
  const [series, setSeries] = useState<Record<string, number[]>>({});
  useEffect(() => {
    Object.keys(PERP_META).forEach((sym) =>
      chartData(sym, 3600).then((d) => setSeries((s) => ({ ...s, [sym]: d.candles.slice(-48).map((c) => c.close) }))).catch(() => {}),
    );
  }, []);
  return (
    <div className="board reveal" role="list">
      <div className="board-head"><span>Market</span><span>Last 48 hours</span><span>Price</span><span>Open interest</span><span>Funding per day</span><span /></div>
      {markets.map((m) => {
        const pts = series[m.symbol] ?? [];
        const chg = pts.length > 1 ? (m.price / 1e8 / pts[0] - 1) * 100 : 0;
        return (
          <div key={m.symbol} className="board-row" role="listitem" onClick={() => go(`trade/${m.symbol}`)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && go(`trade/${m.symbol}`)}>
            <div className="sym"><TokenIcon symbol={m.symbol} size={36} /><div><b>{m.symbol}</b><small>{m.name}, up to {m.maxLeverage}x</small></div></div>
            <Spark points={pts} up={chg >= 0} />
            <div>
              <div className="px num"><Roll text={"$" + px(m.price, m.symbol)} /></div>
              <div className={`num right ${chg >= 0 ? "long" : "short"}`} style={{ fontSize: 12.5, marginTop: 4 }}>{pts.length > 1 ? `${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%` : ""}</div>
            </div>
            <div className="meta num"><span>long / short</span>${money(m.longSize, 0)} / ${money(m.shortSize, 0)}</div>
            <div className="meta num"><span>{m.fundingBpsDay > 0 ? "longs pay" : m.fundingBpsDay < 0 ? "shorts pay" : "balanced"}</span>{(Math.abs(m.fundingBpsDay) / 100).toFixed(3)}%</div>
            <span className="link" style={{ justifySelf: "end" }}>Trade</span>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Drag the leverage and watch the liquidation line move over real BTC history. */
function Explainer({ markets }: { markets: PerpMarket[] }) {
  const m = markets.find((x) => x.symbol === "BTC");
  const [lev, setLev] = useState(10);
  const [long, setLong] = useState(true);
  const [closes, setCloses] = useState<number[]>([]);
  useEffect(() => { chartData("BTC", 3600).then((d) => setCloses(d.candles.slice(-120).map((c) => c.close))).catch(() => {}); }, []);
  const entry = m ? m.price / 1e8 : closes[closes.length - 1] ?? 0;
  const size = 1000, margin = size / lev;
  const liq = m ? liqPriceFor(long, entry * 1e8, size * 1e6, margin * 1e6 - size * 1e6 * m.feeBps / 1e4, m.maintenanceBps) / 1e8 : 0;
  const move = entry ? Math.abs(liq / entry - 1) * 100 : 0;

  // how often did BTC move that far against this side within a day, over the window?
  const hits = useMemo(() => {
    let n = 0;
    for (let i = 0; i + 24 < closes.length; i += 24) {
      const day = closes.slice(i, i + 24);
      const a = day[0];
      const worst = long ? Math.min(...day) / a - 1 : Math.max(...day) / a - 1;
      if (Math.abs(worst) * 100 >= move) n++;
    }
    return n;
  }, [closes, move, long]);
  const days = Math.floor(closes.length / 24);

  const w = 640, h = 280;
  // keep the axis readable at low leverage: a liquidation price far off the chart is pinned to its edge
  const shown = liq ? (long ? Math.max(liq, entry * 0.82) : Math.min(liq, entry * 1.18)) : 0;
  const lo = Math.min(...closes, shown || Infinity, entry) * 0.995;
  const hi = Math.max(...closes, shown || 0, entry) * 1.005;
  const y = (v: number) => h - ((v - lo) / (hi - lo || 1)) * h;
  const path = closes.map((c, i) => `${i ? "L" : "M"}${((i / Math.max(1, closes.length - 1)) * w).toFixed(1)},${y(c).toFixed(1)}`).join(" ");
  const liqY = shown ? y(shown) : h;

  return (
    <div className="explain reveal">
      <div className="control">
        <h2 style={{ marginBottom: 0 }}>How far is too far?</h2>
        <p className="sub" style={{ margin: 0 }}>Leverage decides how much the price can move against you before a keeper closes the position. Drag it and watch the line over the last {days || 5} days of Bitcoin.</p>
        <div className="seg" data-side={long ? "long" : "short"} role="radiogroup" aria-label="Side">
          <button role="radio" aria-checked={long} className={long ? "on" : ""} onClick={() => setLong(true)}>Long</button>
          <button role="radio" aria-checked={!long} className={!long ? "on" : ""} onClick={() => setLong(false)}>Short</button>
        </div>
        <div className="lev-row">
          <input className="lev" type="range" min={1} max={25} value={lev} aria-label="Leverage"
            style={{ ["--p" as any]: `${((lev - 1) / 24) * 100}%` }} onChange={(e) => setLev(Number(e.target.value))} />
          <span className="lev-val num"><Roll text={`${lev}x`} /></span>
        </div>
        <p className="verdict">
          At {lev}x {long ? "long" : "short"}, a <em className="num">{move.toFixed(1)}%</em> {long ? "fall" : "rise"} to <em className="num">${liq.toLocaleString("en-US", { maximumFractionDigits: 0 })}</em> liquidates you.
          {days > 0 && <> Bitcoin moved that far within a day on <em>{hits} of {days}</em> recent days.</>}
        </p>
      </div>
      <svg viewBox={`0 0 ${w} ${h + 24}`} role="img" aria-label={`BTC price over ${days} days with the liquidation price for ${lev}x ${long ? "long" : "short"}`}>
        <defs>
          <linearGradient id="dz" x1="0" x2="0" y1={long ? "0" : "1"} y2={long ? "1" : "0"}>
            <stop offset="0" stopColor="var(--rust)" stopOpacity="0.0" />
            <stop offset="1" stopColor="var(--rust)" stopOpacity="0.28" />
          </linearGradient>
        </defs>
        {liq > 0 && (long
          ? <rect x="0" y={Math.max(0, liqY)} width={w} height={Math.max(0, h - liqY)} fill="url(#dz)" style={{ transition: "y .5s, height .5s" }} />
          : <rect x="0" y="0" width={w} height={Math.max(0, Math.min(h, liqY))} fill="url(#dz)" style={{ transition: "height .5s" }} />)}
        <path d={path} fill="none" stroke="var(--parch-2)" strokeWidth="1.4" />
        <line x1="0" x2={w} y1={y(entry)} y2={y(entry)} stroke="var(--ember)" strokeDasharray="4 4" />
        <text x={w} y={y(entry) - 6} textAnchor="end" fill="var(--ember)" fontSize="12">entry ${entry.toLocaleString("en-US", { maximumFractionDigits: 0 })}</text>
        {liq > 0 && (
          <g style={{ transform: `translateY(${liqY}px)`, transition: "transform .5s cubic-bezier(.2,.8,.2,1)" }}>
            <line x1="0" x2={w} y1="0" y2="0" stroke="var(--rust)" strokeWidth="1.6" />
            <text x="0" y={long ? 16 : -8} fill="var(--rust)" fontSize="12">liquidation ${liq.toLocaleString("en-US", { maximumFractionDigits: 0 })}{shown !== liq ? " (further than shown)" : ""}</text>
          </g>
        )}
      </svg>
    </div>
  );
}
