import { chromium } from "playwright-core";
const [url, out, ...times] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await (await b.newContext({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1 })).newPage();
const t0 = Date.now();
await p.goto(url, { waitUntil: "domcontentloaded" });
for (const t of times.map(Number)) {
  const wait = t - (Date.now() - t0); if (wait > 0) await p.waitForTimeout(wait);
  if (t >= 9000 && t < 9100) await p.evaluate(() => window.scrollTo({ top: 900 }));
  await p.screenshot({ path: `${out}-${t}.png` });
}
await b.close();
