import { ArrowUpRight, Copy } from "lucide-react";
import { useState } from "react";
import { CHAIN, FAUCETS } from "../config";
import { Banner } from "../components/Banner";
import { TokenIcon } from "../components/bits";
import { call } from "../lib/adena";
import { units } from "../lib/format";
import { useHearth } from "../lib/store";

export function Faucet() {
  const { address, wallet, markets, connect, toast, refresh } = useHearth();
  const [busy, setBusy] = useState<string | null>(null);

  async function drip(symbol: string, path: string) {
    if (!address) return connect();
    setBusy(symbol);
    try {
      await call(address, [{ pkgPath: path, func: "Faucet" }], 8_000_000);
      toast({ tone: "ok", title: `${symbol} received`, body: "The tokens are in your wallet." });
      await refresh();
    } catch (e: any) {
      toast({ tone: "err", title: `${symbol} faucet`, body: e?.message ?? String(e) });
    } finally {
      setBusy(null);
    }
  }

  const rows = [
    { symbol: "GNOT", name: "Native gas token", bal: wallet["ugnot"] ?? 0, how: "From the gno.land Faucet Hub. It asks you to solve a captcha." },
    ...FAUCETS.map((f) => {
      const m = markets.find((x) => x.symbol === f.symbol);
      return { symbol: f.symbol, name: f.note, bal: m ? wallet[m.key] ?? 0 : 0, how: `${f.amount} ${f.symbol} per request, once an hour per address.`, path: f.path };
    }),
  ];
  return (
    <div className="page" style={{ maxWidth: 980 }}>
      <Banner art="faucet-night.webp" focus="50% 55%" title="Test tokens">
        Emberhall runs on the {CHAIN.chainId} testnet, so nothing here has value. Get <b>GNOT</b> for gas first, then <b>HUSD</b> to trade and lend,
        and <b>HLUM</b> if you want collateral whose price swings.
      </Banner>

      <div className="panel">
        <table className="tbl num">
          <thead><tr><th>Token</th><th>How to get it</th><th className="r">Your balance</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.symbol}>
                <td><span className="asset"><TokenIcon symbol={r.symbol} size={30} /><span>{r.symbol}<small>{r.name}</small></span></span></td>
                <td className="muted" style={{ whiteSpace: "normal" }}>{r.how}</td>
                <td className="r">{address ? units(r.bal, 6, 2) : "—"}</td>
                <td className="r">
                  {"path" in r && r.path ? (
                    <button className="btn btn-ember btn-sm" disabled={busy === r.symbol} onClick={() => drip(r.symbol, r.path!)}>
                      {busy === r.symbol ? "Confirm in Adena…" : address ? `Get ${r.symbol}` : "Connect wallet"}
                    </button>
                  ) : (
                    <span className="act">
                      <a className="btn btn-ghost btn-sm" href={CHAIN.faucet} target="_blank" rel="noreferrer">Open Faucet Hub <ArrowUpRight size={13} /></a>
                      {address && (
                        <button className="btn btn-quiet btn-sm" onClick={() => { navigator.clipboard.writeText(address); toast({ tone: "info", title: "Address copied" }); }}>
                          <Copy size={13} /> Copy address
                        </button>
                      )}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
