import { chromium } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await (await b.newContext({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25 })).newPage();
await p.goto(process.argv[2], { waitUntil: "networkidle" }); await p.waitForTimeout(4000);
await p.screenshot({ path: process.argv[3], fullPage: process.argv[4] === "full" }); await b.close();
