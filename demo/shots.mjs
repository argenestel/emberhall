// Retakes the README / DoraHacks screenshots from the live site (same file names).
import { chromium } from "playwright-core";
const SITE = "https://emberhall-zeta.vercel.app";
const OUT = process.argv[2];
const b = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--hide-scrollbars"] });
const p = await (await b.newContext({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25 })).newPage();
const wait = (ms) => p.waitForTimeout(ms);
async function at(hash, name, scrollSel, offset = 90) {
  await p.goto(SITE + "/#/" + hash, { waitUntil: "networkidle" }).catch(() => {});
  await p.evaluate(() => window.scrollTo(0, 0));
  await wait(4500);
  if (scrollSel) { await p.evaluate(({ s, o }) => { const e = document.querySelector(s); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - o); }, { s: scrollSel, o: offset }); await wait(1800); }
  await p.screenshot({ path: `${OUT}/${name}.png` });
}
await at("", "01-landing");
await at("", "02-board", "#markets", 0);
await at("", "03-explainer", ".explain", 80);
await at("trade/GNOT", "04-trade-btc");
await at("vault", "06-vault");
await at("lend", "07-lend");
await at("liquidations", "08-liquidations");
await at("leaderboard", "09-leaderboard");
await at("faucet", "11-faucet");
await b.close();
