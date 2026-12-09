import { chromium } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await (await b.newContext({ viewport: { width: 1536, height: 864 } })).newPage();
const errs = [];
p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
p.on("console", (m) => m.type() === "error" && errs.push("console: " + m.text().slice(0, 160)));
for (const r of ["", "trade", "lend", "vault", "leaderboard", "liquidations", "faucet"]) {
  await p.goto("https://emberhall-zeta.vercel.app/#/" + r, { waitUntil: "networkidle" }).catch(() => {});
  await p.waitForTimeout(2500);
  if (r === "vault") await p.screenshot({ path: process.argv[2] });
}
console.log(errs.length ? errs.join("\n") : "no errors");
await b.close();
