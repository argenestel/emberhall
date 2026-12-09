import { CHAIN, PATHS, REPO_URL } from "../config";
import { TokenIcon, ThemeButton, WalletButton } from "../components/bits";
import { Logo, NAV } from "../components/Shell";
import { ago } from "../lib/format";
import { useHearth } from "../lib/store";
import { money, px, who } from "./Trade";

export function Landing({ theme, toggleTheme, go }: { theme: string; toggleTheme: () => void; go: (r: string) => void }) {
  const { perpMarkets, fills, vault, markets, stats } = useHearth();
  const volume = perpMarkets.reduce((s, m) => s + m.volume, 0);
  const oi = perpMarkets.reduce((s, m) => s + m.longSize + m.shortSize, 0);
  const lent = markets.reduce((s, m) => s + (m.totalSupply * m.price) / 10 ** m.decimals, 0) / 1e8;
  const best = [...markets].sort((a, b) => b.supplyRateBps - a.supplyRateBps)[0];

  return (
    <div className="landing">
      <header className="l-top">
        <a className="brand" href="#/"><Logo size={28} /><span className="serif" style={{ fontSize: 25 }}>Hearth</span></a>
        <nav className="nav" aria-label="Main">{NAV.slice(0, 4).map((n) => <a key={n.route} href={`#/${n.route}`}>{n.label}</a>)}</nav>
        <div className="top-right">
          <ThemeButton theme={theme} toggle={toggleTheme} className="icon-btn" />
          <WalletButton />
        </div>
      </header>

      <section className="hero">
        <img src={theme === "day" ? "art/hero-day.webp" : "art/hero-night.webp"} alt="" />
        <div className="hero-inner">
          <div>
            <h1>Perps and lending, kept on gno.land.</h1>
            <p className="lede">
              Go long or short on BTC, ETH, SOL, GNOT and HLUM with up to 25x, or lend for interest. Every price, position and liquidation is state in a Gno realm you can read for yourself.
            </p>
            <div className="ctas">
              <button className="btn btn-ember btn-lg" onClick={() => go("trade/BTC")}>Open the terminal</button>
              <button className="btn btn-ghost btn-lg" onClick={() => go("lend")}>Lend and borrow</button>
            </div>
          </div>
          <div className="livecard" aria-label="Latest fills">
            <div className="lc-head"><span><span className="dot live" style={{ marginRight: 7 }} />Latest fills on {CHAIN.chainId}</span><span>{fills[0] ? ago(fills[0].time) : ""}</span></div>
            {fills.slice(0, 6).map((f, i) => {
              const buy = (f.kind === "open") === f.long;
              return (
                <div className="lc-row num" key={i}>
                  <span style={{ display: "flex", gap: 8, alignItems: "center" }}><TokenIcon symbol={f.market} size={20} /><b>{f.market}</b></span>
                  <span style={{ color: "rgba(235,229,216,.7)" }}>
                    {f.kind === "open" ? "opened" : f.kind === "liquidate" ? "liquidated" : f.kind === "tp" ? "took profit" : f.kind === "sl" ? "stopped out" : "closed"} {f.long ? "long" : "short"} · {who(f.trader)}
                  </span>
                  <span className={buy ? "long" : "short"}>${money(f.size, 0)}</span>
                </div>
              );
            })}
            {fills.length === 0 && <div className="lc-row"><span /><span>Reading the chain…</span><span /></div>}
            <div className="lc-foot">Prices: {perpMarkets.slice(0, 3).map((m) => `${m.symbol} $${px(m.price, m.symbol)}`).join("   ")}</div>
          </div>
        </div>
      </section>

      <section className="l-section" style={{ paddingTop: 24 }}>
        <div className="l-numbers num">
          <div><b>${money(volume, 0)}</b><span>Perp volume</span></div>
          <div><b>${money(oi, 0)}</b><span>Open interest</span></div>
          <div><b>${money(vault?.nav ?? 0, 0)}</b><span>Vault net asset value</span></div>
          <div><b>${lent.toLocaleString("en-US", { maximumFractionDigits: 0 })}</b><span>Supplied to lending, {stats?.users ?? 0} accounts</span></div>
        </div>
      </section>

      <section className="l-section">
        <h2>Two markets, one ledger</h2>
        <p className="sub">Both products settle in HUSD and GNOT on the same chain, price off the same oracle, and can be liquidated by anyone.</p>
        <div className="l-two">
          <article className="l-prod">
            <img src="art/card-borrow.webp" alt="" />
            <div className="in">
              <h3>Perpetual futures</h3>
              <p>Isolated-margin longs and shorts against a shared vault. Take-profit and stop-loss orders are filled by keepers; funding follows the long and short imbalance.</p>
              <ul className="num">
                {perpMarkets.map((m) => (
                  <li key={m.symbol}><span>{m.symbol}-PERP, up to {m.maxLeverage}x</span><b>${px(m.price, m.symbol)}</b></li>
                ))}
              </ul>
              <button className="btn btn-ember" onClick={() => go("trade/BTC")}>Trade perps</button>
            </div>
          </article>
          <article className="l-prod">
            <img src="art/card-supply.webp" alt="" />
            <div className="in">
              <h3>Lending</h3>
              <p>Supply GNOT, HUSD or HLUM and earn a rate that rises with use, or borrow against your supply while your health factor stays above 1.00.</p>
              <ul className="num">
                {markets.map((m) => (
                  <li key={m.key}><span>{m.symbol} supply / borrow</span><b>{(m.supplyRateBps / 100).toFixed(2)}% / {(m.borrowRateBps / 100).toFixed(2)}%</b></li>
                ))}
              </ul>
              <button className="btn btn-ghost" onClick={() => go("lend")}>{best ? `Earn on ${best.symbol}` : "Lend"}</button>
            </div>
          </article>
        </div>
      </section>

      <section className="l-section">
        <h2>Start in three steps</h2>
        <p className="sub">Everything is on the {CHAIN.chainId} testnet, so it costs nothing but a captcha.</p>
        <div className="steps">
          <div><h4>Get gas and test dollars</h4><p>Install Adena, take GNOT from the gno.land Faucet Hub, then mint 1,000 HUSD from the Hearth faucet.</p></div>
          <div><h4>Pick a market and a side</h4><p>Choose leverage and margin. The ticket shows your entry, fee and liquidation price before you sign.</p></div>
          <div><h4>Manage or let keepers act</h4><p>Close, add margin or set triggers. If price crosses your stop or your liquidation price, a keeper settles it.</p></div>
        </div>
      </section>

      <section className="l-section">
        <div className="split">
          <div>
            <h2>Written in Gno</h2>
            <p className="sub">Hearth is five realms and a math package. The perp engine, the money market and the oracle are each a few hundred lines you can read on gnoweb, call with gnokey or import from your own realm.</p>
            <a className="btn btn-ghost" href={REPO_URL} target="_blank" rel="noreferrer">Read the source</a>
          </div>
          <pre className="codeblock">
<span className="c">// {PATHS.perp.replace("gno.land/", "")}</span>{"\n"}
<span className="k">func</span> OpenPosition(cur realm, symbol string, long bool,{"\n"}
{"    "}margin, size, takeProfit, stopLoss int64) int64 {"{"}{"\n"}
{"    "}m := mustMarket(symbol){"\n"}
{"    "}fee := lm.MulDivUp(size, m.FeeBps, BPS){"\n"}
{"    "}<span className="k">if</span> size {">"} (margin-fee)*m.MaxLeverage {"{"}{"\n"}
{"        "}panic("leverage above max"){"\n"}
{"    }"}{"\n"}
{"    "}m.settleFunding(){"\n"}
{"    "}entry := execPrice(m, markPrice(m), long){"\n"}
{"    "}pull(cur, caller, margin){"\n"}
{"    "}<span className="c">// …record the position, open interest and fee</span>{"\n"}
{"}"}
          </pre>
        </div>
      </section>

      <footer className="l-foot">
        <span>Hearth on gno.land {CHAIN.chainId}. Test tokens only; nothing here has value.</span>
        <span style={{ display: "flex", gap: 18 }}>
          <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
          <a href={`${CHAIN.gnoweb}/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/perp`} target="_blank" rel="noreferrer">Perp realm</a>
          <a href={`${CHAIN.gnoweb}/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/pool`} target="_blank" rel="noreferrer">Lending realm</a>
        </span>
      </footer>
    </div>
  );
}
