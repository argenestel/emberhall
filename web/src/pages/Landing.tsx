import { useEffect, useMemo, useRef, useState } from "react";
import { CHAIN, PERP_META, REPO_URL } from "../config";
import { TokenIcon, WalletButton } from "../components/bits";
import { Roll, useFlash, useParallax, useReveal } from "../components/motion";
import { Logo, NAV } from "../components/Shell";
import { ago } from "../lib/format";
import { chartData, liqPriceFor, type Fill, type PerpMarket } from "../lib/perp";
import { useHearth } from "../lib/store";
import { money, px, who } from "./Trade";

const NS = "g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf";

function verb(f: Fill) {
  if (f.kind === "open") return f.long ? "Long" : "Short";
  if (f.kind === "liquidate") return "Liquidated";
  if (f.kind === "tp") return "Take-profit";
  if (f.kind === "sl") return "Stop-loss";
  return "Closed";
}

const fillKey = (f: Fill) => `${f.time}${f.trader}${f.size}${f.kind}`;

/** Frosted cards over the painting: the three newest fills on chain. A new fill pushes in from the top. */
function FillCards({ fills }: { fills: Fill[] }) {
  const seen = useRef<Set<string> | null>(null);
  const fresh = useMemo(() => {
    const now = new Set<string>();
    if (seen.current) fills.forEach((f) => !seen.current!.has(fillKey(f)) && now.add(fillKey(f)));
    seen.current = new Set(fills.map(fillKey));
    return now;
  }, [fills]);
  return (
    <div className="glass-stack" aria-live="polite" aria-label="Latest fills on chain">
      {fills.slice(0, 3).map((f) => (
        <div key={fillKey(f)} className={`glass-card ${fresh.has(fillKey(f)) ? "fresh" : ""}`}>
          <span className="gc-icon"><TokenIcon symbol={f.market} size={26} /></span>
          <div className="gc-body">
            <b>{verb(f)} {f.market}-PERP</b>
            <span>{who(f.trader)} · ${money(f.size, 0)}</span>
          </div>
          <span className="gc-time">{ago(f.time)}</span>
        </div>
      ))}
    </div>
  );
}

const SCENES = [
  { route: "trade/GNOT", label: "Trade", title: "Go long or short GNOT", art: "trade-night.webp", text: "Trade GNOT, plus BTC and ETH, against one shared vault." },
  { route: "lend", label: "Lend", title: "Earn on idle tokens", art: "card-borrow.webp", text: "Supply GNOT or test tokens, borrow against them, watch your health factor." },
  { route: "vault", label: "Vault", title: "Back the market", art: "card-supply.webp", text: "Deposit into the vault that takes the other side of every trade." },
  { route: "liquidations", label: "Keep", title: "Keep it solvent", art: "card-health.webp", text: "Positions near liquidation are public. Anyone can close one for a fee." },
];

function Gallery({ go }: { go: (r: string) => void }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="gallery">
      {SCENES.map((s, i) => (
        <button key={s.route} className={`g-card ${open === i ? "open" : ""}`} onMouseEnter={() => setOpen(i)} onFocus={() => setOpen(i)} onClick={() => go(s.route)}
          aria-label={`${s.title}: ${s.text}`}>
          <span className="g-img" style={{ backgroundImage: `url(art/${s.art})` }} aria-hidden />
          <span className="g-pill"><span className="faint">{i + 1}</span> {s.label}</span>
          <span className="g-text"><b>{s.title}</b><span>{s.text}</span></span>
        </button>
      ))}
    </div>
  );
}

export function Landing({ go }: { theme?: string; toggleTheme?: () => void; go: (r: string) => void }) {
  const { perpMarkets, fills, vault, markets, openPositions } = useHearth();
  const volume = perpMarkets.reduce((s, m) => s + m.volume, 0);
  const lent = markets.reduce((s, m) => s + (m.totalSupply * m.price) / 10 ** m.decimals, 0) / 1e8;
  const heroRef = useRef<HTMLElement>(null);
  useParallax(heroRef);
  useReveal([perpMarkets.length > 0]);

  return (
    <div className="landing">
      <section className="chero" ref={heroRef}>
        <div className="chero-bg" style={{ backgroundImage: "url(art/hero-night.webp)" }} aria-hidden />
        <header className="c-top">
          <a className="brand" href="#/"><Logo size={30} /><span className="brand-name">Emberhall</span></a>
          <nav className="c-nav" aria-label="Main">{NAV.slice(0, 4).map((n) => <a key={n.route} href={`#/${n.route}`}>{n.label}</a>)}</nav>
          <div className="top-right">
            <WalletButton />
          </div>
        </header>
        <div className="chero-copy">
          <h1>Trade and lend GNOT on gno.land</h1>
          <p>Perpetual futures on GNOT, BTC and ETH, and a money market for GNOT and GRC20 tokens. Every position lives in Gno realms.</p>
          <div className="ctas">
            <button className="pill pill-white" onClick={() => go("trade/GNOT")}>Trade GNOT <span aria-hidden>›</span></button>
            <button className="pill pill-glass" onClick={() => go("lend")}>Lend and borrow</button>
          </div>
        </div>
        <FillCards fills={fills} />
        <a className="chero-status" href="#markets" onClick={(e) => { e.preventDefault(); document.getElementById("markets")?.scrollIntoView({ behavior: "smooth" }); }}>
          <span className="dot live" /> {openPositions.length} open positions · ${money(volume, 0)} traded on {CHAIN.chainId} <span aria-hidden>↓</span>
        </a>
      </section>

      <div className="paper">
        <section className="p-section" id="markets">
          <h2 className="p-title" data-reveal>GNOT first, priced on chain and moving right now.</h2>
          <p className="p-sub" data-reveal style={{ ["--d" as any]: "80ms" }}>GNOT, Bitcoin and Ether follow real prices through the Emberhall oracle. HLUM is a GRC20 test token on gno.land. Choose a market to open the terminal.</p>
          <div className="frame" data-reveal style={{ ["--d" as any]: "160ms" }}><Board markets={perpMarkets} go={go} /></div>
          <div className="leads" data-reveal style={{ ["--d" as any]: "120ms" }}>
            <p><b>One vault —</b> every trade is made against a shared liquidity pool holding <span className="num">${money(vault?.nav ?? 0, 0)}</span>. It earns fees and funding and pays winning traders.</p>
            <p><b>Open liquidations —</b> anyone can close an unhealthy position or fill a take-profit order and keep the keeper fee. Nothing waits on us.</p>
            <p><b>Lending too —</b> <span className="num">${lent.toLocaleString("en-US", { maximumFractionDigits: 0 })}</span> is supplied to the money market, with kinked rates and health-factor liquidations.</p>
          </div>
        </section>

        <section className="p-section wide">
          <h2 className="p-title" data-reveal>From a first trade to keeping the market solvent.</h2>
          <p className="p-sub" data-reveal style={{ ["--d" as any]: "80ms" }}>Four places to start. Each one reads and writes the same realms on {CHAIN.chainId}.</p>
          <div data-reveal style={{ ["--d" as any]: "160ms" }}><Gallery go={go} /></div>
        </section>

        <section className="p-section">
          <Explainer markets={perpMarkets} />
        </section>

        <section className="p-section wide">
          <div className="band" data-reveal>
            <div className="band-img" style={{ backgroundImage: "url(art/final-dawn.webp)" }} aria-hidden />
            <h2>Plain Gno underneath.</h2>
            <p>Six packages and a small bot server. Every number on this page comes from one of them.</p>
          </div>
          <div className="leads narrow" data-reveal style={{ ["--d" as any]: "120ms" }}>
            <p><b>Perp realm —</b> positions, open interest, funding and the vault live in one realm. <a className="link" href={`${CHAIN.gnoweb}/r/${NS}/hearth/perp`} target="_blank" rel="noreferrer">View on gnoweb</a></p>
            <p><b>Lending pool —</b> a Compound-style money market built on a reusable math package. <a className="link" href={`${CHAIN.gnoweb}/r/${NS}/hearth/pool`} target="_blank" rel="noreferrer">View on gnoweb</a></p>
            <p><b>Bots —</b> a feeder publishes real prices, a keeper liquidates, and four labelled bots keep the markets moving. <a className="link" href={REPO_URL} target="_blank" rel="noreferrer">Read the source</a></p>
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
      <path className="area" d={`${d} L${w},${h} L0,${h} Z`} fill={color} opacity="0.08" />
      <path className="line" d={d} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" pathLength={1} />
    </svg>
  );
}

function BoardRow({ m, i, pts, go }: { m: PerpMarket; i: number; pts: number[]; go: (r: string) => void }) {
  const flash = useFlash(m.price);
  const chg = pts.length > 1 ? (m.price / 1e8 / pts[0] - 1) * 100 : 0;
  return (
    <div className="board-row" role="listitem" style={{ ["--i" as any]: i }} onClick={() => go(`trade/${m.symbol}`)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && go(`trade/${m.symbol}`)}>
      <div className="sym"><TokenIcon symbol={m.symbol} size={36} /><div><b>{m.symbol}</b><small>{m.name}, up to {m.maxLeverage}x</small></div></div>
      <Spark points={pts} up={chg >= 0} />
      <div>
        <div className={`px num ${flash}`}><Roll text={"$" + px(m.price, m.symbol)} /></div>
        <div className={`num right ${chg >= 0 ? "long" : "short"}`} style={{ fontSize: 12.5, marginTop: 4 }}>{pts.length > 1 ? `${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%` : ""}</div>
      </div>
      <div className="meta num"><span>long / short</span>${money(m.longSize, 0)} / ${money(m.shortSize, 0)}</div>
      <div className="meta num"><span>{m.fundingBpsDay > 0 ? "longs pay" : m.fundingBpsDay < 0 ? "shorts pay" : "balanced"}</span>{(Math.abs(m.fundingBpsDay) / 100).toFixed(3)}%</div>
      <span className="btn btn-ghost btn-sm go-btn" style={{ justifySelf: "end" }}>Trade <span className="arrow" aria-hidden>›</span></span>
    </div>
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
    <div className="board" role="list">
      <div className="board-head"><span>Market</span><span>Last 48 hours</span><span>Price</span><span>Open interest</span><span>Funding per day</span><span /></div>
      {markets.length === 0 && [0, 1, 2, 3].map((i) => (
        <div key={i} className="board-row skeleton" aria-hidden><span /><span /><span /><span /><span /><span /></div>
      ))}
      {markets.map((m, i) => <BoardRow key={m.symbol} m={m} i={i} pts={series[m.symbol] ?? []} go={go} />)}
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
    <div className="explain" data-reveal>
      <div className="control">
        <h2 className="p-title" style={{ textAlign: "left", margin: 0 }}>How far can the price move?</h2>
        <p className="p-sub" style={{ textAlign: "left", margin: 0 }}>Leverage decides how much the price can move against you before a keeper closes the position. Drag the slider to see the liquidation price against the last {days || 5} days of Bitcoin.</p>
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
