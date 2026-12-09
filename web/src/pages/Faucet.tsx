import { ArrowUpRight, Copy, Droplets } from "lucide-react";
import { useState } from "react";
import { CHAIN, FAUCETS } from "../config";
import { TokenIcon } from "../components/bits";
import { call } from "../lib/adena";
import { units } from "../lib/format";
import { useHearth } from "../lib/store";

export function Faucet() {
  const { address, wallet, markets, connect, toast, refresh } = useHearth();
  const [busy, setBusy] = useState<string | null>(null);
  const gnot = markets.find((m) => m.native);

  async function drip(symbol: string, path: string) {
    if (!address) return connect();
    setBusy(symbol);
    try {
      await call(address, [{ pkgPath: path, func: "Faucet" }], 8_000_000);
      toast({ tone: "ok", title: `${symbol} received`, body: "Tokens are in your wallet." });
      await refresh();
    } catch (e: any) {
      toast({ tone: "err", title: `${symbol} faucet`, body: e?.message ?? String(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <p className="muted" style={{ marginTop: 0, maxWidth: 640 }}>
        Hearth runs on the {CHAIN.chainId} testnet. Get GNOT for gas from the official faucet, then mint the test tokens below.
        HLUM's price moves, so it's the asset to use if you want to watch a liquidation.
      </p>
      <div className="faucet-grid">
        <div className="card">
          <div className="asset"><TokenIcon symbol="GNOT" size={40} /><div><b>GNOT</b><small>Native gas token</small></div></div>
          <div className="serif" style={{ fontSize: 30 }}>{address ? units(wallet["ugnot"] ?? 0, gnot?.decimals ?? 6, 2) : "—"}</div>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>From the gno.land Faucet Hub (needs a captcha).</p>
          <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
            <a className="btn btn-dark btn-sm" href={CHAIN.faucet} target="_blank" rel="noreferrer">Open faucet <ArrowUpRight size={14} /></a>
            {address && (
              <button className="btn btn-ghost btn-sm" onClick={() => { navigator.clipboard.writeText(address); toast({ tone: "info", title: "Address copied" }); }}>
                <Copy size={14} /> Copy address
              </button>
            )}
          </div>
        </div>
        {FAUCETS.map((f) => {
          const m = markets.find((x) => x.symbol === f.symbol);
          return (
            <div className="card" key={f.symbol}>
              <div className="asset"><TokenIcon symbol={f.symbol} size={40} /><div><b>{f.symbol}</b><small>{f.note}</small></div></div>
              <div className="serif" style={{ fontSize: 30 }}>{address && m ? units(wallet[m.key] ?? 0, m.decimals, 2) : "—"}</div>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>{f.amount} {f.symbol} per drip, once an hour per address.</p>
              <button className="btn btn-amber btn-sm" style={{ marginTop: "auto", alignSelf: "flex-start" }} disabled={busy === f.symbol} onClick={() => drip(f.symbol, f.path)}>
                <Droplets size={14} /> {busy === f.symbol ? "Confirm in Adena…" : address ? `Get ${f.symbol}` : "Connect wallet"}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
