import { ArrowDown, ArrowRight, ArrowUpRight, Check, Flame, HandCoins, Landmark, ShieldAlert, Undo2 } from "lucide-react";
import { useEffect, useState, type ReactElement } from "react";
import { CHAIN, PATHS, REPO_URL } from "../config";
import { TokenIcon, ThemeButton } from "../components/bits";
import { ago, pct, short, units, usd } from "../lib/format";
import type { Activity } from "../lib/gno";
import { useHearth } from "../lib/store";

const KIND_ICON: Record<string, ReactElement> = {
  supply: <Landmark size={17} />,
  withdraw: <Undo2 size={17} />,
  borrow: <HandCoins size={17} />,
  repay: <Check size={17} />,
  liquidate: <ShieldAlert size={17} />,
};

const KIND_TEXT: Record<string, string> = {
  supply: "Supplied",
  withdraw: "Withdrew",
  borrow: "Borrowed",
  repay: "Repaid",
  liquidate: "Liquidated",
};

const SAMPLE: Activity[] = [
  { time: 0, kind: "supply", user: "", symbol: "HUSD", amount: 0 },
  { time: 0, kind: "borrow", user: "", symbol: "GNOT", amount: 0 },
  { time: 0, kind: "repay", user: "", symbol: "HLUM", amount: 0 },
];

export function Landing({ theme, toggleTheme, go }: { theme: "day" | "night"; toggleTheme: () => void; go: (r: string) => void }) {
  const { markets, stats, activity } = useHearth();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on);
    return () => window.removeEventListener("scroll", on);
  }, []);

  const dec = (sym: string) => markets.find((m) => m.symbol === sym)?.decimals ?? 6;
  const feed = (activity.length ? activity : SAMPLE).slice(0, 3);
  const live = activity.length > 0;

  // bars for tiles: per-market share of supply / borrow
  const supBars = markets.map((m) => (m.totalSupply * m.price) / 10 ** m.decimals);
  const borBars = markets.map((m) => (m.totalBorrows * m.price) / 10 ** m.decimals);

  return (
    <>
      <nav className={`nav ${scrolled ? "scrolled" : ""}`}>
        <a href="#/" className="brand"><Flame size={22} color="var(--amber)" /> Hearth</a>
        <div className="nav-links">
          <a href="#how">How it works</a>
          <a href="#markets">Markets</a>
          <a href="#gno">Built in Gno</a>
          <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
        </div>
        <div className="nav-right">
          <ThemeButton theme={theme} toggle={toggleTheme} />
          <button className="btn btn-light" onClick={() => go("app")}>
            Open app <ArrowRight size={16} />
          </button>
        </div>
      </nav>

      <header className="hero">
        <img className="hero-img" src={theme === "night" ? "/art/hero-night.webp" : "/art/hero-day.webp"} alt="A lantern-lit terrace with a hearth and brass scales above a misty sea" />
        <div className="hero-inner">
          <h1>
            Lend and borrow on gno.land.
            <br />
            <em>Keep the hearth warm.</em>
          </h1>
          <p className="lede">
            Supply GNOT or tokens and earn interest. Borrow against them in one transaction. Every rate, price and position
            lives in a Gno realm you can read.
          </p>
          <div className="hero-ctas">
            <button className="btn btn-light" onClick={() => go("app")}>
              <Flame size={16} /> Start lending <ArrowRight size={16} />
            </button>
            <a className="btn btn-glass" href="#how">How it works</a>
          </div>
        </div>

        <div className="hero-feed" aria-label="Recent protocol activity">
          {feed.map((a, i) => (
            <div className="feed-card" key={i} style={{ animationDelay: `${0.2 + i * 0.15}s` }}>
              <div className="ico">{KIND_ICON[a.kind] ?? <Flame size={17} />}</div>
              <div>
                <b>
                  {KIND_TEXT[a.kind] ?? a.kind} {live ? units(a.amount, dec(a.symbol), 2) : ""} {a.symbol}
                </b>
                <span>{live ? `by ${short(a.user)}` : a.kind === "supply" ? "Earning from the first second" : a.kind === "borrow" ? "Against collateral, no forms" : "Debt cleared, collateral freed"}</span>
              </div>
              <time>{live ? ago(a.time) : "live"}</time>
            </div>
          ))}
        </div>

        <a href="#stats" className="hero-pill">
          <span className="dot" /> Live on {CHAIN.chainId} · {markets.length || 3} markets <ArrowDown size={14} />
        </a>
      </header>

      <section className="section" id="stats">
        <div className="tiles">
          <div className="tile">
            <div className="label"><span>Total supplied</span><span className="faint">USD</span></div>
            <div className="value">{stats ? usd(stats.supplied) : "—"}</div>
            <Bars values={supBars} />
          </div>
          <div className="tile">
            <div className="label"><span>Total borrowed</span><span className="faint">USD</span></div>
            <div className="value">{stats ? usd(stats.borrowed) : "—"}</div>
            <Bars values={borBars} />
          </div>
          <div className="tile">
            <div className="label"><span>Accounts</span><span className="faint">unique</span></div>
            <div className="value">{stats?.users ?? "—"}</div>
            <Bars values={markets.map((m) => m.utilBps + 300)} />
          </div>
          <div className="tile">
            <div className="label"><span>Transactions</span><span className="faint">on-chain</span></div>
            <div className="value">{stats?.txs ?? "—"}</div>
            <Bars values={activity.slice(0, 16).map((a) => Math.log10(a.amount + 10))} />
          </div>
        </div>
      </section>

      <section className="section" id="how">
        <div className="section-head">
          <div className="eyebrow">How it works</div>
          <h2>From first deposit to first loan<br />in three steps.</h2>
          <p>Hearth is an over-collateralized money market. Rates follow how much of the pool is in use, and every account is watched by its health factor.</p>
        </div>
        <div className="journey">
          <article className="jcard">
            <img src="/art/card-supply.webp" alt="" />
            <span className="step"><i>1</i>Supply</span>
            <div className="copy">
              <h3>Put idle tokens to work</h3>
              <p>Deposit GNOT, HUSD or HLUM. You receive pool shares that grow as borrowers pay interest, and you can withdraw any time liquidity allows.</p>
            </div>
          </article>
          <article className="jcard">
            <img src="/art/card-borrow.webp" alt="" />
            <span className="step"><i>2</i>Borrow</span>
            <div className="copy">
              <h3>Borrow against it</h3>
              <p>Use your supply as collateral and borrow any listed asset up to its collateral factor.</p>
            </div>
          </article>
          <article className="jcard">
            <img src="/art/card-health.webp" alt="" />
            <span className="step"><i>3</i>Watch</span>
            <div className="copy">
              <h3>Keep your light on</h3>
              <p>If your health factor falls below 1.00, anyone can repay part of your debt and claim collateral at a bonus.</p>
            </div>
          </article>
        </div>
        <div className="claims">
          <p><b>Rates that follow the pool —</b> a kinked model keeps rates low while there is spare liquidity and raises them sharply as the pool nears full use.</p>
          <p><b>Liquidations anyone can run —</b> the Watchtower lists every account sorted by health, and liquidating takes one call.</p>
          <p><b>Readable in gnoweb —</b> the realm renders its own dashboard. Open it on gno.land, no frontend needed.</p>
        </div>
      </section>

      <section className="section" id="markets">
        <div className="section-head">
          <div className="eyebrow">Markets</div>
          <h2>Live rates, straight from the realm.</h2>
          <p>Prices come from the Hearth oracle. Rates are recalculated every second from utilization.</p>
        </div>
        <div className="table-card">
          <table className="t">
            <thead>
              <tr>
                <th>Asset</th>
                <th className="r">Price</th>
                <th className="r hide-sm">Supplied</th>
                <th className="r hide-sm">Borrowed</th>
                <th className="r">Utilization</th>
                <th className="r">Supply APY</th>
                <th className="r">Borrow APY</th>
              </tr>
            </thead>
            <tbody>
              {markets.map((m) => (
                <tr key={m.key} className="clickable" onClick={() => go("app/markets")}>
                  <td>
                    <div className="asset">
                      <TokenIcon symbol={m.symbol} />
                      <div><b>{m.symbol}</b><small>{m.name}</small></div>
                    </div>
                  </td>
                  <td className="r">{usd(m.price, 4)}</td>
                  <td className="r hide-sm">{units(m.totalSupply, m.decimals, 2)}</td>
                  <td className="r hide-sm">{units(m.totalBorrows, m.decimals, 2)}</td>
                  <td className="r"><span className="util"><i style={{ width: pct(m.utilBps) }} /></span>{pct(m.utilBps, 1)}</td>
                  <td className="r safe">{pct(m.supplyRateBps)}</td>
                  <td className="r">{pct(m.borrowRateBps)}</td>
                </tr>
              ))}
              {markets.length === 0 && (
                <tr><td colSpan={7} className="empty">Reading the realm…</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section" id="gno">
        <div className="code-wrap">
          <div>
            <div className="eyebrow">Built in Gno</div>
            <h2 className="serif" style={{ fontSize: 40, lineHeight: 1.1, margin: "0 0 10px", fontWeight: 400 }}>Other realms can build on it.</h2>
            <p className="muted">
              The pool is a plain Gno realm. Any realm can supply, borrow or repay GRC20 tokens through it, and the math
              lives in a stateless package anyone can import.
            </p>
            <ul className="list-check">
              <li><Check size={18} color="var(--safe)" /><span><b>lendmath</b> — 128-bit MulDiv, kinked rate models, health factor and liquidation math.</span></li>
              <li><Check size={18} color="var(--safe)" /><span><b>pool</b> — native GNOT and any GRC20 registered in grc20reg.</span></li>
              <li><Check size={18} color="var(--safe)" /><span><b>oracle</b> — permissioned price feed with history, readable by any realm.</span></li>
            </ul>
          </div>
          <pre className="code">
            <span className="c">{"// your realm, borrowing on behalf of itself\n"}</span>
            <span className="k">import</span> <span className="s">"gno.land/r/…/hearth/pool"</span>{"\n\n"}
            <span className="k">func</span> <span className="f">OpenVault</span>(cur <span className="k">realm</span>, amt <span className="k">int64</span>) {"{\n"}
            {"  "}husd.<span className="f">Approve</span>(<span className="k">cross</span>(cur), pool.<span className="f">PoolAddress</span>(), amt){"\n"}
            {"  "}pool.<span className="f">Supply</span>(<span className="k">cross</span>(cur), husdKey, amt){"\n"}
            {"  "}pool.<span className="f">Borrow</span>(<span className="k">cross</span>(cur), <span className="s">"ugnot"</span>, amt/<span className="s">4</span>){"\n"}
            {"}\n\n"}
            <span className="c">{"// or just read it\n"}</span>
            hf := lendmath.<span className="f">HealthFactor</span>(collateralLT, debt)
          </pre>
        </div>
      </section>

      <section className="final">
        <img src="/art/final-dawn.webp" alt="Dawn over the cliff terrace as the lanterns go out" />
        <div>
          <h2>
            Light the hearth.
            <br />
            <em>Lend on gno.land today.</em>
          </h2>
          <div className="hero-ctas" style={{ justifyContent: "center" }}>
            <button className="btn btn-light" onClick={() => go("app")}>Open app <ArrowRight size={16} /></button>
            <a className="btn btn-glass" href={`${CHAIN.gnoweb}/r/${PATHS.pool.split("/r/")[1]}`} target="_blank" rel="noreferrer">
              View in gnoweb <ArrowUpRight size={16} />
            </a>
          </div>
        </div>
      </section>

      <footer className="footer">
        <div>
          <span className="serif" style={{ fontSize: 22, color: "var(--ink)" }}>Hearth</span>
          <div>Testnet software, built for the Gnome Tavern hackathon. Not affiliated with gno.land.</div>
        </div>
        <div className="links">
          <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
          <a href={`${CHAIN.gnoweb}/r/${PATHS.pool.split("/r/")[1]}`} target="_blank" rel="noreferrer">Pool realm</a>
          <a href={`${CHAIN.gnoweb}/r/${PATHS.oracle.split("/r/")[1]}`} target="_blank" rel="noreferrer">Oracle</a>
          <a href="#/app/faucet">Faucet</a>
        </div>
      </footer>
    </>
  );
}

function Bars({ values }: { values: number[] }) {
  const vals = values.length ? values : [1, 1, 1];
  const max = Math.max(...vals, 1e-9);
  const padded = [...vals];
  while (padded.length < 16) padded.unshift(max * 0.08);
  return (
    <div className="bars">
      {padded.slice(-16).map((v, i) => (
        <i key={i} style={{ height: `${Math.max(6, (v / max) * 100)}%`, opacity: 0.35 + (i / 16) * 0.6 }} />
      ))}
    </div>
  );
}
