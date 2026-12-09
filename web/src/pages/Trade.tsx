import { ChevronDown, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BOTS, HUSD_KEY, PATHS, PERP_META } from "../config";
import { TokenIcon } from "../components/bits";
import { PriceChart } from "../components/PriceChart";
import { Roll } from "../components/motion";
import { call } from "../lib/adena";
import { ago, clock, short, toBase } from "../lib/format";
import { execPrice, liqPriceFor, USD, type Fill, type PerpMarket, type PerpPosition } from "../lib/perp";
import { useHearth } from "../lib/store";

export function money(v: number, d = 2) {
  return (v / USD).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}
export function signed(v: number, d = 2) {
  return (v >= 0 ? "+" : "−") + "$" + money(Math.abs(v), d);
}
export function px(p: number, sym: string) {
  const d = PERP_META[sym]?.digits ?? 2;
  return (p / 1e8).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}
export function who(addr: string, me?: string | null) {
  if (me && addr === me) return "You";
  return BOTS[addr] ?? short(addr);
}

export function Trade({ symbol, go, theme }: { symbol: string; go: (r: string) => void; theme: string }) {
  const { perpMarkets, fills, myPositions, openPositions, address } = useHearth();
  const m = perpMarkets.find((x) => x.symbol === symbol) ?? perpMarkets[0];
  useEffect(() => {
    if (m) document.title = `${px(m.price, m.symbol)} ${m.symbol}-PERP · Emberhall`;
    return () => { document.title = "Emberhall"; };
  }, [m?.price, m?.symbol]);
  if (!m) return (
    <div className="term term-skeleton" aria-busy="true" aria-label="Reading markets from gno.land">
      <div className="panel strip"><span className="sk w30" /><span className="sk w15" /><span className="sk w20" /></div>
      <div className="panel chart"><span className="sk-chart" /></div>
      <div className="panel tape">{Array.from({ length: 9 }, (_, i) => <span key={i} className="sk row" />)}</div>
      <div className="panel ticket"><span className="sk w60" /><span className="sk tall" /><span className="sk tall" /><span className="sk w80" /></div>
      <div className="panel bottom">{Array.from({ length: 4 }, (_, i) => <span key={i} className="sk row" />)}</div>
    </div>
  );
  return (
    <div className="term">
      <Strip m={m} markets={perpMarkets} go={go} />
      <PriceChart symbol={m.symbol} theme={theme} fills={fills} positions={myPositions} livePrice={m.price} />
      <Tape fills={fills} symbol={m.symbol} me={address} />
      <Ticket m={m} />
      <Bottom mine={myPositions} all={openPositions} fills={fills} me={address} />
    </div>
  );
}

// ---------------------------------------------------------------------------

function Strip({ m, markets, go }: { m: PerpMarket; markets: PerpMarket[]; go: (r: string) => void }) {
  const [open, setOpen] = useState(false);
  const pickRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuAt, setMenuAt] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  useEffect(() => {
    if (!open) return;
    const r = pickRef.current?.getBoundingClientRect();
    if (r) setMenuAt({ left: r.left, top: r.bottom + 6 });
    const close = (e: Event) => {
      const t = e.target as Node;
      if (!pickRef.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", () => setOpen(false), { once: true });
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const prev = useRef(m.price);
  const [dir, setDir] = useState<"up" | "down" | "">("");
  const priceRef = useRef<HTMLDivElement>(null);
  useEffect(() => { prev.current = m.price; setDir(""); }, [m.symbol]);
  useEffect(() => {
    if (m.price !== prev.current) {
      const up = m.price > prev.current;
      setDir(up ? "up" : "down");
      prev.current = m.price;
      const t = setTimeout(() => setDir(""), 1800);
      return () => clearTimeout(t);
    }
  }, [m.price]);
  const oi = m.longSize + m.shortSize;
  const longShare = oi > 0 ? m.longSize / oi : 0.5;
  return (
    <div className="panel strip">
      <div className="mpick" ref={pickRef}>
        <button onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="listbox">
          <TokenIcon symbol={m.symbol} size={32} />
          <div style={{ textAlign: "left" }}>
            <b>{m.symbol}-PERP</b>
            <small>{m.name} · up to {m.maxLeverage}x</small>
          </div>
          <ChevronDown size={15} className="faint" />
        </button>
        {open && createPortal(
          <div className="mpick-menu" role="listbox" ref={menuRef} style={{ position: "fixed", left: menuAt.left, top: menuAt.top }}>
            {markets.map((x) => {
              const f = x.fundingBpsDay;
              return (
                <button key={x.symbol} className={x.symbol === m.symbol ? "on" : ""} role="option" aria-selected={x.symbol === m.symbol}
                  onClick={() => { setOpen(false); go(`trade/${x.symbol}`); }}>
                  <TokenIcon symbol={x.symbol} size={24} />
                  <span><b>{x.symbol}-PERP</b> <small className="faint">{x.maxLeverage}x</small></span>
                  <span className="num">${px(x.price, x.symbol)}</span>
                  <span className={`num ${f > 0 ? "short" : f < 0 ? "long" : "faint"}`} style={{ fontSize: 11.5, minWidth: 58, textAlign: "right" }}>
                    {(f / 100).toFixed(3)}%
                  </span>
                </button>
              );
            })}
          </div>,
          document.body,
        )}
      </div>
      <div ref={priceRef} className={`bigprice num ${dir} ${dir ? "flash-" + dir : ""}`} aria-live="polite"><Roll text={"$" + px(m.price, m.symbol)} /></div>
      <div className="stat ora"><span>Oracle update</span><b className="num">{ago(m.priceAt)}</b></div>
      <div className="stat">
        <span>Open interest, long / short</span>
        <b className="num">${money(m.longSize, 0)} / ${money(m.shortSize, 0)}</b>
        <div className="oibar" aria-hidden><i style={{ width: `${longShare * 100}%` }} /></div>
      </div>
      <div className="stat">
        <span>Funding per day</span>
        <b className={`num ${m.fundingBpsDay > 0 ? "short" : m.fundingBpsDay < 0 ? "long" : ""}`}>
          {(m.fundingBpsDay / 100).toFixed(3)}% {m.fundingBpsDay > 0 ? "longs pay" : m.fundingBpsDay < 0 ? "shorts pay" : ""}
        </b>
      </div>
      <div className="stat vol"><span>Volume</span><b className="num">${money(m.volume, 0)}</b></div>
      <div className="stat opt"><span>Fills</span><b className="num">{m.trades}</b></div>
      <div className="mtabs" role="tablist" aria-label="Markets">
        {markets.map((x) => (
          <button key={x.symbol} role="tab" aria-selected={x.symbol === m.symbol} className={x.symbol === m.symbol ? "on" : ""} onClick={() => go(`trade/${x.symbol}`)}>
            <TokenIcon symbol={x.symbol} size={18} /> {x.symbol}
          </button>
        ))}
      </div>
      <div className="stat opt"><span>Fee / spread</span><b className="num">{(m.feeBps / 100).toFixed(2)}% / {(m.spreadBps / 100).toFixed(2)}%</b></div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Tape({ fills, symbol, me }: { fills: Fill[]; symbol: string; me: string | null }) {
  const [all, setAll] = useState(false);
  const rows = all ? fills : fills.filter((f) => f.market === symbol);
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const keys = fills.map((f) => `${f.time}${f.trader}${f.size}${f.kind}`);
    if (!seen.current) { seen.current = new Set(keys); return; }
    const novel = fills.filter((_, i) => !seen.current!.has(keys[i]));
    keys.forEach((k) => seen.current!.add(k));
    if (!novel.length) return;
    setFresh(new Set(novel.map((f) => `${f.time}${f.trader}${f.size}${f.kind}`)));
  }, [fills]);
  return (
    <div className="panel tape">
      <div className="panel-head">
        <div className="ptabs">
          <button className={!all ? "on" : ""} onClick={() => setAll(false)}>{symbol} fills</button>
          <button className={all ? "on" : ""} onClick={() => setAll(true)}>All markets</button>
        </div>
      </div>
      <div className="tape-list" ref={listRef}>
        <div className="tape-row head"><span>Price</span><span>Size</span><span>Time</span></div>
        {rows.length === 0 && <div className="empty"><p>No fills in this market yet. The first trade will show up here.</p></div>}
        {rows.map((f, i) => {
          const buy = (f.kind === "open") === f.long;
          const k = `${f.time}${f.trader}${f.size}${f.kind}`;
          return (
            <div key={k + i} className={`tape-row num ${fresh.has(k) ? "fresh" : ""}`}
              title={`${who(f.trader, me)} · ${f.kind} ${f.long ? "long" : "short"}${f.kind !== "open" ? ` · PnL ${signed(f.pnl)}` : ""}`}>
              <span className={buy ? "long" : "short"}>
                {all && <span className="faint">{f.market} </span>}{px(f.price, f.market)}
                {f.kind !== "open" && f.kind !== "close" && <span className="tag">{f.kind === "liquidate" ? "liq" : f.kind}</span>}
              </span>
              <span>${money(f.size, 0)}</span>
              <span className="faint">{clock(f.time)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Ticket({ m }: { m: PerpMarket }) {
  const { address, wallet, perpAddress, connect, refresh, toast, myPositions } = useHearth();
  const [long, setLong] = useState(true);
  const [marginIn, setMarginIn] = useState("");
  const [lev, setLev] = useState(5);
  const [useTrig, setUseTrig] = useState(false);
  const [tpIn, setTpIn] = useState("");
  const [slIn, setSlIn] = useState("");
  const [busy, setBusy] = useState(false);
  const goRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { setLev((l) => Math.min(l, m.maxLeverage)); }, [m.maxLeverage]);

  const bal = wallet[HUSD_KEY] ?? 0;
  const margin = toBase(marginIn, 6);
  const fee = m.feeBps / 10_000;
  const size = Math.floor((margin * lev) / (1 + lev * fee));
  const feeAmt = Math.ceil(size * fee);
  const entry = execPrice(m, long);
  const liq = size > 0 ? liqPriceFor(long, entry, size, margin - feeAmt, m.maintenanceBps) : 0;
  const tp = useTrig ? toBase(tpIn, 8) : 0;
  const sl = useTrig ? toBase(slIn, 8) : 0;
  const fundingDay = (size * m.fundingBpsDay) / 10_000 * (long ? 1 : -1);

  const problem = !address ? null
    : bal === 0 ? "Get test HUSD first"
    : margin <= 0 ? "Enter margin"
    : margin > bal ? "Not enough HUSD"
    : size < 10 * USD ? "Minimum size is $10"
    : m.paused ? "Market paused"
    : tp > 0 && (long ? tp <= m.price : tp >= m.price) ? "Take-profit is on the wrong side of the price"
    : sl > 0 && (long ? sl >= m.price : sl <= m.price) ? "Stop-loss is on the wrong side of the price"
    : sl > 0 && liq > 0 && (long ? sl <= liq : sl >= liq) ? "Stop-loss is past the liquidation price"
    : null;

  async function submit() {
    if (!address) return connect();
    if (bal === 0) { window.location.hash = "/faucet"; return; }
    if (!perpAddress) return;
    setBusy(true);
    try {
      await call(address, [
        { pkgPath: PATHS.husd, func: "Approve", args: [perpAddress, String(margin)] },
        { pkgPath: PATHS.perp, func: "OpenPosition", args: [m.symbol, String(long), String(margin), String(size), String(tp), String(sl)] },
      ], 50_000_000);
      toast({ tone: "ok", title: `${long ? "Long" : "Short"} ${m.symbol} opened`, body: `$${money(size)} at about $${px(entry, m.symbol)}` });
      setMarginIn("");
      await refresh();
    } catch (e: any) {
      toast({ tone: "err", title: "Order failed", body: e?.message ?? String(e) });
    } finally {
      setBusy(false);
    }
  }

  const marks = [1, 2, 5, 10, m.maxLeverage].filter((v, i, a) => v <= m.maxLeverage && a.indexOf(v) === i);
  const upnl = myPositions.reduce((s, p) => s + p.pnl - p.funding, 0);
  const used = myPositions.reduce((s, p) => s + p.margin, 0);
  return (
    <aside className="panel ticket" aria-label="Order ticket">
      <div className="panel-head"><h3>Place an order</h3><span className="spacer" /><span className="chip">Isolated margin</span></div>
      <div className="panel-body">
        <div className="seg" role="radiogroup" aria-label="Side" data-side={long ? "long" : "short"}>
          <button role="radio" aria-checked={long} className={long ? "on" : ""} onClick={() => setLong(true)}>Long</button>
          <button role="radio" aria-checked={!long} className={!long ? "on" : ""} onClick={() => setLong(false)}>Short</button>
        </div>
        <div className="field">
          <label htmlFor="margin">
            <span>Margin</span>
            <button onClick={() => setMarginIn(String(Math.floor(bal / USD)))} disabled={!address}>
              Balance {address ? money(bal) : "—"} HUSD
            </button>
          </label>
          <div className="input">
            <input id="margin" inputMode="decimal" placeholder="0.00" value={marginIn} onChange={(e) => setMarginIn(e.target.value.replace(",", "."))} />
            <span>HUSD</span>
          </div>
        </div>
        <div className="field">
          <label htmlFor="lev"><span>Leverage</span><span>max {m.maxLeverage}x</span></label>
          <div className="lev-row">
            <input id="lev" className="lev" type="range" min={1} max={m.maxLeverage} step={1} value={lev}
              style={{ ["--p" as any]: `${((lev - 1) / Math.max(1, m.maxLeverage - 1)) * 100}%` }}
              onChange={(e) => setLev(Number(e.target.value))} />
            <span className="lev-val num"><Roll text={`${lev}x`} /></span>
          </div>
          <div className="lev-marks">{marks.map((v) => <button key={v} onClick={() => setLev(v)}>{v}x</button>)}</div>
        </div>
        <div>
          <label className="check">
            <input type="checkbox" checked={useTrig} onChange={(e) => setUseTrig(e.target.checked)} />
            Take-profit and stop-loss
          </label>
          {useTrig && (
            <div className="trig" style={{ marginTop: 8 }}>
              <div className="input"><input aria-label="Take-profit price" inputMode="decimal" placeholder="Take-profit" value={tpIn} onChange={(e) => setTpIn(e.target.value)} /><span>$</span></div>
              <div className="input"><input aria-label="Stop-loss price" inputMode="decimal" placeholder="Stop-loss" value={slIn} onChange={(e) => setSlIn(e.target.value)} /><span>$</span></div>
            </div>
          )}
        </div>
        <div className="kv num">
          <div><span>Position size</span><span>{size > 0 ? <Roll text={`$${money(size)}`} /> : "—"}</span></div>
          <div><span>Entry price, after spread</span><span>${px(entry, m.symbol)}</span></div>
          <div><span>Liquidation price</span><span className="warn">{liq > 0 ? <Roll text={`$${px(liq, m.symbol)}`} /> : "—"}</span></div>
          <div><span>Opening fee</span><span>{size > 0 ? `$${money(feeAmt)}` : "—"}</span></div>
          <div><span>Funding at current rate</span><span className={fundingDay > 0 ? "short" : fundingDay < 0 ? "long" : ""}>{size > 0 ? `${fundingDay > 0 ? "pay" : "earn"} $${money(Math.abs(fundingDay))}/day` : "—"}</span></div>
        </div>
        <button ref={goRef} className={`btn btn-lg btn-block ${busy ? "busy" : ""} ${!address ? "btn-ember" : long ? "btn-long" : "btn-short"}`} disabled={busy || (!!address && !!problem && bal > 0)} onClick={submit}>
          {!address ? "Connect wallet" : busy ? "Confirm in Adena…" : problem ?? `${long ? "Long" : "Short"} ${m.symbol} · $${money(size, 0)}`}
        </button>
        <p className="ticket-note">Fills at the oracle price plus a {(m.spreadBps / 100).toFixed(2)}% spread. The Emberhall vault takes the other side. Approval and order go in one transaction.</p>
        <a className="ticket-art" href="#/" style={{ backgroundImage: "url(art/card-health.webp)" }}>
          <b>How far can the price move?</b>
          <span>See your liquidation price against the last five days of Bitcoin ›</span>
        </a>
      </div>
      <div className="acct num">
        <div className="row"><span className="faint">Wallet</span><span>{address ? `${money(bal)} HUSD` : "Not connected"}</span></div>
        <div className="row"><span className="faint">Margin in positions</span><span>${money(used)}</span></div>
        <div className="row"><span className="faint">Unrealized PnL</span><span className={upnl >= 0 ? "long" : "short"}>{signed(upnl)}</span></div>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------

type Tab = "mine" | "triggers" | "history" | "all";

function Bottom({ mine, all, fills, me }: { mine: PerpPosition[]; all: PerpPosition[]; fills: Fill[]; me: string | null }) {
  const [tab, setTab] = useState<Tab>(me ? "mine" : "all");
  useEffect(() => { setTab(me ? "mine" : "all"); }, [me]);
  const [manage, setManage] = useState<PerpPosition | null>(null);
  const trig = mine.filter((p) => p.takeProfit || p.stopLoss);
  const hist = me ? fills.filter((f) => f.trader === me) : [];
  const sortedAll = useMemo(() => [...all].sort((a, b) => b.openedAt - a.openedAt || b.id - a.id), [all]);
  return (
    <div className="panel bottom">
      <div className="panel-head">
        <div className="ptabs" role="tablist">
          <button role="tab" aria-selected={tab === "mine"} className={tab === "mine" ? "on" : ""} onClick={() => setTab("mine")}>Positions <span className="count">{mine.length}</span></button>
          <button role="tab" aria-selected={tab === "triggers"} className={tab === "triggers" ? "on" : ""} onClick={() => setTab("triggers")}>TP / SL <span className="count">{trig.length}</span></button>
          <button role="tab" aria-selected={tab === "history"} className={tab === "history" ? "on" : ""} onClick={() => setTab("history")}>My fills</button>
          <button role="tab" aria-selected={tab === "all"} className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>All open positions <span className="count">{all.length}</span></button>
        </div>
      </div>
      <div className="tbl-wrap">
        {tab === "mine" && (mine.length ? <PositionTable rows={mine} me={me} onManage={setManage} /> : <Empty me={me} text="Open a long or short from the ticket and it appears here with live PnL and its liquidation price." />)}
        {tab === "triggers" && (trig.length ? <TriggerTable rows={trig} onManage={setManage} /> : <Empty me={me} text="Positions with a take-profit or stop-loss show here. A keeper bot fills them when the price crosses." />)}
        {tab === "history" && (hist.length ? <FillTable rows={hist} me={me} /> : <Empty me={me} text="Your opens, closes and liquidations will be listed here." />)}
        {tab === "all" && (sortedAll.length ? <PositionTable rows={sortedAll} me={me} onManage={setManage} showOwner /> : <Empty me="x" text="No open positions on Emberhall right now." />)}
      </div>
      {manage && <ManageModal p={manage} onClose={() => setManage(null)} />}
    </div>
  );
}

function Empty({ me, text }: { me: string | null; text: string }) {
  const { connect } = useHearth();
  return (
    <div className="empty">
      <div className="vignette" style={{ backgroundImage: "url(art/card-health.webp)" }} aria-hidden />
      <b>{me ? "Nothing here yet" : "Connect a wallet"}</b>
      <p>{me ? text : "Emberhall works with the Adena wallet. Your positions belong to your address and only you can close them."}</p>
      {!me && <button className="btn btn-ember btn-sm" onClick={connect}>Connect wallet</button>}
    </div>
  );
}

function PositionTable({ rows, me, onManage, showOwner }: { rows: PerpPosition[]; me: string | null; onManage: (p: PerpPosition) => void; showOwner?: boolean }) {
  const { address, refresh, toast } = useHearth();
  async function liquidate(p: PerpPosition) {
    if (!address) return;
    try {
      await call(address, [{ pkgPath: PATHS.perp, func: "Liquidate", args: [String(p.id)] }], 40_000_000);
      toast({ tone: "ok", title: `Liquidated #${p.id}`, body: "The liquidation fee was sent to your wallet." });
      refresh();
    } catch (e: any) {
      toast({ tone: "err", title: "Liquidation failed", body: e?.message ?? String(e) });
    }
  }
  return (
    <table className="tbl num">
      <thead>
        <tr>
          <th>Market</th>{showOwner && <th>Trader</th>}<th className="r">Size</th><th className="r">Entry</th><th className="r">Mark</th>
          <th className="r">Liq. price</th><th className="r">Margin</th><th className="r">PnL</th><th className="r" />
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => {
          const net = p.pnl - p.funding;
          const lev = p.equity > 0 ? p.size / p.equity : 0;
          return (
            <tr key={p.id} className={Date.now() / 1000 - p.openedAt < 20 ? "arrive" : ""}>
              <td>
                <span className="asset"><TokenIcon symbol={p.market} size={22} />
                  <span>{p.market}-PERP <span className={`chip ${p.long ? "long" : "short"}`}>{p.long ? "Long" : "Short"} {lev > 0 ? lev.toFixed(1) + "x" : ""}</span></span>
                </span>
              </td>
              {showOwner && <td className={p.owner === me ? "" : "muted"}>{who(p.owner, me)}</td>}
              <td className="r">${money(p.size)}</td>
              <td className="r">{px(p.entryPrice, p.market)}</td>
              <td className="r">{px(p.markPrice, p.market)}</td>
              <td className="r warn">{p.liqPrice ? px(p.liqPrice, p.market) : "—"}</td>
              <td className="r">${money(p.margin)}</td>
              <td className="r pnl-cell">
                <b className={net >= 0 ? "long" : "short"}>{signed(net)}</b>
                <small>{((net / p.margin) * 100).toFixed(1)}% of margin</small>
              </td>
              <td className="r">
                {p.owner === me ? (
                  <button className="btn btn-ghost btn-sm" onClick={() => onManage(p)}>Manage</button>
                ) : p.liquidatable ? (
                  <button className="btn btn-ember btn-sm" onClick={() => liquidate(p)} disabled={!address}>Liquidate</button>
                ) : null}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TriggerTable({ rows, onManage }: { rows: PerpPosition[]; onManage: (p: PerpPosition) => void }) {
  return (
    <table className="tbl num">
      <thead><tr><th>Market</th><th className="r">Mark</th><th className="r">Take-profit</th><th className="r">Stop-loss</th><th className="r">Size</th><th /></tr></thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id}>
            <td>{p.market}-PERP <span className={`chip ${p.long ? "long" : "short"}`}>{p.long ? "Long" : "Short"}</span></td>
            <td className="r">{px(p.markPrice, p.market)}</td>
            <td className="r long">{p.takeProfit ? px(p.takeProfit, p.market) : "—"}</td>
            <td className="r short">{p.stopLoss ? px(p.stopLoss, p.market) : "—"}</td>
            <td className="r">${money(p.size)}</td>
            <td className="r"><button className="btn btn-ghost btn-sm" onClick={() => onManage(p)}>Edit</button></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function FillTable({ rows, me }: { rows: Fill[]; me: string | null }) {
  const KIND: Record<string, string> = { open: "Open", close: "Close", liquidate: "Liquidated", tp: "Take-profit", sl: "Stop-loss" };
  return (
    <table className="tbl num">
      <thead><tr><th>Time</th><th>Market</th><th>Action</th><th>Trader</th><th className="r">Size</th><th className="r">Price</th><th className="r">Realized PnL</th></tr></thead>
      <tbody>
        {rows.map((f, i) => (
          <tr key={i}>
            <td className="muted">{ago(f.time)}</td>
            <td>{f.market}-PERP</td>
            <td><span className={`chip ${f.kind === "liquidate" ? "ember" : f.long ? "long" : "short"}`}>{KIND[f.kind]} {f.long ? "long" : "short"}</span></td>
            <td className="muted">{who(f.trader, me)}</td>
            <td className="r">${money(f.size)}</td>
            <td className="r">{px(f.price, f.market)}</td>
            <td className={`r ${f.kind === "open" ? "faint" : f.pnl >= 0 ? "long" : "short"}`}>{f.kind === "open" ? "—" : signed(f.pnl)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------------------

function ManageModal({ p, onClose }: { p: PerpPosition; onClose: () => void }) {
  const { address, perpAddress, wallet, refresh, toast } = useHearth();
  const [mode, setMode] = useState<"close" | "margin" | "triggers">("close");
  const [pctClose, setPctClose] = useState(100);
  const [addIn, setAddIn] = useState("");
  const [tpIn, setTpIn] = useState(p.takeProfit ? String(p.takeProfit / 1e8) : "");
  const [slIn, setSlIn] = useState(p.stopLoss ? String(p.stopLoss / 1e8) : "");
  const [busy, setBusy] = useState(false);
  const net = p.pnl - p.funding;

  async function run(label: string, calls: Parameters<typeof call>[1]) {
    if (!address) return;
    setBusy(true);
    try {
      await call(address, calls, 45_000_000);
      toast({ tone: "ok", title: label });
      await refresh();
      onClose();
    } catch (e: any) {
      toast({ tone: "err", title: `${label} failed`, body: e?.message ?? String(e) });
    } finally {
      setBusy(false);
    }
  }
  const closeSize = pctClose >= 100 ? 0 : Math.floor((p.size * pctClose) / 100);
  const add = toBase(addIn, 6);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={`Manage position ${p.id}`}>
        <div className="modal-head">
          <div className="asset">
            <TokenIcon symbol={p.market} />
            <div>
              <h3>{p.market}-PERP {p.long ? "long" : "short"} <span className="faint">#{p.id}</span></h3>
              <small className={net >= 0 ? "long" : "short"}>{signed(net)} on ${money(p.size)}</small>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="tabs">
          <button className={mode === "close" ? "on" : ""} onClick={() => setMode("close")}>Close</button>
          <button className={mode === "margin" ? "on" : ""} onClick={() => setMode("margin")}>Add margin</button>
          <button className={mode === "triggers" ? "on" : ""} onClick={() => setMode("triggers")}>TP / SL</button>
        </div>
        <div className="modal-body">
          {mode === "close" && (
            <>
              <div className="field">
                <label><span>Amount to close</span><span className="num">{pctClose}% · ${money(pctClose >= 100 ? p.size : closeSize)}</span></label>
                <input type="range" min={10} max={100} step={5} value={pctClose} onChange={(e) => setPctClose(Number(e.target.value))} style={{ width: "100%", accentColor: "var(--ember)" }} />
                <div className="lev-marks">{[25, 50, 75, 100].map((v) => <button key={v} onClick={() => setPctClose(v)}>{v}%</button>)}</div>
              </div>
              <div className="kv num">
                <div><span>Mark price</span><span>{px(p.markPrice, p.market)}</span></div>
                <div><span>Estimated PnL realized</span><span className={net >= 0 ? "long" : "short"}>{signed((net * pctClose) / 100)}</span></div>
              </div>
              <button className="btn btn-ember btn-block btn-lg" disabled={busy} onClick={() => run(pctClose >= 100 ? `Closed #${p.id}` : `Closed ${pctClose}% of #${p.id}`, [{ pkgPath: PATHS.perp, func: "ClosePosition", args: [String(p.id), String(closeSize)] }])}>
                {busy ? "Confirm in Adena…" : pctClose >= 100 ? "Close position" : `Close ${pctClose}%`}
              </button>
            </>
          )}
          {mode === "margin" && (
            <>
              <div className="amount"><input inputMode="decimal" placeholder="0.00" value={addIn} onChange={(e) => setAddIn(e.target.value)} autoFocus /><span className="muted">HUSD</span></div>
              <p className="note">Wallet {money(wallet[`${PATHS.husd}.HUSD`] ?? 0)} HUSD. More margin moves the liquidation price away (now {px(p.liqPrice, p.market)}).</p>
              <button className="btn btn-ember btn-block btn-lg" disabled={busy || add <= 0 || !perpAddress} onClick={() => run(`Added margin to #${p.id}`, [
                { pkgPath: PATHS.husd, func: "Approve", args: [perpAddress!, String(add)] },
                { pkgPath: PATHS.perp, func: "AddMargin", args: [String(p.id), String(add)] },
              ])}>{busy ? "Confirm in Adena…" : "Add margin"}</button>
            </>
          )}
          {mode === "triggers" && (
            <>
              <div className="trig">
                <div className="field"><label>Take-profit</label><div className="input"><input inputMode="decimal" value={tpIn} onChange={(e) => setTpIn(e.target.value)} placeholder="none" /><span>$</span></div></div>
                <div className="field"><label>Stop-loss</label><div className="input"><input inputMode="decimal" value={slIn} onChange={(e) => setSlIn(e.target.value)} placeholder="none" /><span>$</span></div></div>
              </div>
              <p className="note">Leave a field empty to remove it. Anyone may fill a triggered order; the Emberhall keeper bot usually does within a minute and earns $0.50.</p>
              <button className="btn btn-ember btn-block btn-lg" disabled={busy} onClick={() => run(`Updated TP / SL on #${p.id}`, [
                { pkgPath: PATHS.perp, func: "SetTriggers", args: [String(p.id), String(toBase(tpIn, 8)), String(toBase(slIn, 8))] },
              ])}>{busy ? "Confirm in Adena…" : "Save"}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
