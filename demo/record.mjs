// Records the Emberhall demo scenes as JPEG frame sequences (CDP screencast) and takes screenshots.
// Usage: node record.mjs <outdir> [scene ...]
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const SITE = "https://emberhall-zeta.vercel.app";
const GNOWEB = "https://onyx.testnets.gno.land/r/g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf/hearth/perp";
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.resolve(process.argv[2] || "out");
const ONLY = process.argv.slice(3);
const timing = JSON.parse(fs.readFileSync(path.join(OUT, "timing.json"), "utf8")); // {id: seconds}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--hide-scrollbars", "--force-color-profile=srgb"] });
const ctx = await browser.newContext({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25, colorScheme: "dark" });
const page = await ctx.newPage();
fs.mkdirSync(path.join(OUT, "shots"), { recursive: true });

async function shot(name) {
  await page.screenshot({ path: path.join(OUT, "shots", `${name}.png`) });
}

// Start a screencast; returns stop() which writes frames + a concat list.
async function capture(id) {
  const dir = path.join(OUT, "scenes", id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  const t0 = Date.now();
  cdp.on("Page.screencastFrame", async (f) => {
    const n = frames.length;
    const file = `${String(n).padStart(5, "0")}.jpg`;
    fs.writeFileSync(path.join(dir, file), Buffer.from(f.data, "base64"));
    frames.push({ file, t: (Date.now() - t0) / 1000 });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  return {
    t0,
    async stop(extra = {}) {
      await cdp.send("Page.stopScreencast").catch(() => {});
      const end = (Date.now() - t0) / 1000;
      fs.writeFileSync(path.join(dir, "frames.json"), JSON.stringify({ frames, end, ...extra }));
      await cdp.detach().catch(() => {});
    },
  };
}

async function smoothScrollTo(selector, ms = 1600, offset = 90) {
  await page.evaluate(async ({ selector, ms, offset }) => {
    const el = document.querySelector(selector);
    const from = window.scrollY;
    const to = el.getBoundingClientRect().top + window.scrollY - offset;
    const t0 = performance.now();
    await new Promise((res) => {
      const step = (now) => {
        const p = Math.min(1, (now - t0) / ms);
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        window.scrollTo(0, from + (to - from) * e);
        p < 1 ? requestAnimationFrame(step) : res();
      };
      requestAnimationFrame(step);
    });
  }, { selector, ms, offset });
}

async function go(url, settle = 3500) {
  await page.goto(url, { waitUntil: "networkidle" }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(settle);
}

const dur = (id) => (timing[id] ?? 8) * 1000 + 1200;

const scenes = {
  async "01-hero"() {
    await page.goto(SITE + "/#/", { waitUntil: "domcontentloaded" });
    await sleep(400);
    const c = await capture("01-hero");
    await sleep(6500);
    await shot("01-landing");
    await sleep(dur("01-hero") - 6500);
    await c.stop();
  },
  async "02-board"() {
    await go(SITE + "/#/", 2500);
    const c = await capture("02-board");
    await sleep(500);
    await smoothScrollTo(".board", 1800, 150);
    await sleep(2600);
    await shot("02-board");
    await page.hover(".board-row:nth-child(3)").catch(() => {});
    await sleep(dur("02-board") - 4900);
    await c.stop();
  },
  async "03-explain"() {
    await go(SITE + "/#/", 2000);
    await page.evaluate(() => { const e = document.querySelector(".explain"); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70); });
    await sleep(1500);
    const slider = page.locator(".explain input.lev");
    await slider.evaluate((el) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      set.call(el, "2"); el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await sleep(600);
    const c = await capture("03-explain");
    await sleep(1200);
    const box = await slider.boundingBox();
    const at = (v) => box.x + 8 + ((v - 1) / 24) * (box.width - 16);
    await page.mouse.move(at(2), box.y + box.height / 2);
    await page.mouse.down();
    for (let v = 2; v <= 20; v += 0.25) { await page.mouse.move(at(v), box.y + box.height / 2); await sleep(45); }
    await page.mouse.up();
    await sleep(1200);
    await shot("03-explainer");
    await sleep(Math.max(0, dur("03-explain") - 1200 - 72 * 45 - 1200));
    await c.stop();
  },
  async "04-terminal"() {
    await go(SITE + "/#/trade/BTC", 5000);
    const c = await capture("04-terminal");
    await sleep(2200);
    await shot("04-trade-btc");
    await page.getByRole("button", { name: "15m", exact: true }).click().catch(() => {});
    await sleep(2200);
    const chart = await page.locator(".chart, canvas").first().boundingBox().catch(() => null);
    if (chart) for (let i = 0; i <= 30; i++) { await page.mouse.move(chart.x + chart.width * (0.35 + i * 0.015), chart.y + chart.height * 0.45); await sleep(40); }
    await sleep(800);
    await page.locator(".mtabs button", { hasText: "ETH" }).click().catch(() => {});
    await page.mouse.move(10, 10);
    await sleep(dur("04-terminal") - 2200 - 2200 - 1240 - 800);
    await c.stop();
  },
  async "05-live"() {
    await go(SITE + "/#/trade/ETH", 5000);
    // a terminal card showing the real command being sent
    await page.evaluate(() => {
      const d = document.createElement("div");
      d.id = "demo-term";
      d.style.cssText = "position:fixed;left:24px;top:150px;z-index:90;width:620px;background:rgba(8,10,16,.94);border:1px solid #3a3424;border-radius:6px;padding:14px 16px;font:13.5px/1.55 ui-monospace,Menlo,monospace;color:#e9dfc6;box-shadow:0 18px 50px rgba(0,0,0,.55);white-space:pre-wrap;opacity:0;transition:opacity .35s";
      d.innerHTML = '<div style="color:#8a8270;margin-bottom:6px">terminal</div><div id="demo-cmd"></div><div id="demo-res" style="margin-top:6px"></div>';
      document.body.appendChild(d);
      requestAnimationFrame(() => (d.style.opacity = "1"));
    });
    const cmd = "$ gnokey maketx call -pkgpath gno.land/r/g1rjw4…/hearth/perp \\\n    -func OpenPosition -args ETH -args true \\\n    -args 100000000 -args 1000000000 -args 0 -args 0 \\\n    -chainid onyx-1 hearth-deployer";
    const before = await page.locator(".tape-row:not(.head)").first().textContent().catch(() => "");
    const c = await capture("05-live");
    for (let i = 1; i <= cmd.length; i += 3) {
      await page.evaluate((s) => (document.getElementById("demo-cmd").textContent = s), cmd.slice(0, i));
      await sleep(14);
    }
    const sentAt = (Date.now() - c.t0) / 1000;
    const tx = spawn("bash", ["-c", `export PATH=$HOME/go/bin:$PATH; source "${REPO}/scripts/env.sh"; gnokey maketx call -pkgpath "$PERP" -func OpenPosition -args ETH -args true -args 100000000 -args 1000000000 -args 0 -args 0 -gas-fee 40000ugnot -gas-wanted 40000000 -broadcast -chainid "$GNO_CHAIN_ID" -remote "$GNO_RPC" "$HEARTH_KEY" -insecure-password-stdin < "$HEARTH_PASS_FILE"`], { cwd: REPO });
    let out = "";
    tx.stdout.on("data", (b) => (out += b));
    tx.stderr.on("data", (b) => (out += b));
    const done = new Promise((r) => tx.on("close", r));
    const fillSeen = (async () => {
      for (let i = 0; i < 160; i++) {
        const top = await page.locator(".tape-row:not(.head)").first().textContent().catch(() => "");
        if (top && top !== before) return (Date.now() - c.t0) / 1000;
        await sleep(250);
      }
      return null;
    })();
    await page.evaluate(() => (document.getElementById("demo-res").innerHTML = '<span style="color:#8a8270">broadcasting…</span>'));
    await done;
    const ok = /OK!/.test(out);
    const gas = (out.match(/GAS USED:\s*(\d+)/) || [])[1] || "";
    const ret = (out.match(/\((\d+) int64\)/) || [])[1] || "";
    const okAt = (Date.now() - c.t0) / 1000;
    // the RPC reply can time out even when the tx lands, so confirm from the chain: the fill showing up in the tape
    const fillAt = await fillSeen;
    const landed = ok || fillAt !== null;
    await page.evaluate(({ landed, gas }) => {
      document.getElementById("demo-res").innerHTML = landed
        ? `<span style="color:#8ccf8a">OK!</span>  included in a block${gas ? "  ·  gas used " + Number(gas).toLocaleString() : ""}`
        : '<span style="color:#ee6f55">not confirmed</span>';
    }, { landed, gas });
    await sleep(2200);
    await page.evaluate(() => { const d = document.getElementById("demo-term"); d.style.opacity = "0"; });
    await smoothScrollTo(".bottom", 1400, 330);
    await sleep(3400);
    await shot("05-live-trade");
    await sleep(2000);
    await c.stop({ sentAt, okAt, fillAt, ok, ret, out: out.slice(-400) });
    fs.writeFileSync(path.join(OUT, "position.txt"), ret);
  },
  async "06-vault"() {
    await go(SITE + "/#/vault", 4000);
    const c = await capture("06-vault");
    await sleep(2500);
    await shot("06-vault");
    await page.mouse.move(700, 700);
    await page.mouse.wheel(0, 260);
    await sleep(dur("06-vault") - 2500);
    await c.stop();
  },
  async "07-lend"() {
    await go(SITE + "/#/lend", 4000);
    const c = await capture("07-lend");
    await sleep(2500);
    await shot("07-lend");
    await page.mouse.move(700, 400);
    await sleep(dur("07-lend") - 2500);
    await c.stop();
  },
  async "08-risk"() {
    await go(SITE + "/#/liquidations", 4000);
    const c = await capture("08-risk");
    await sleep(2000);
    await shot("08-liquidations");
    await sleep(dur("08-risk") / 2 - 2000);
    await page.goto(SITE + "/#/leaderboard");
    await sleep(2500);
    await shot("09-leaderboard");
    await sleep(dur("08-risk") / 2 - 2500);
    await c.stop();
  },
  async "09-gnoweb"() {
    await go(GNOWEB, 2500);
    const c = await capture("09-gnoweb");
    await sleep(1800);
    await shot("10-gnoweb-perp");
    await page.mouse.move(760, 500);
    for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, 6); await sleep(60); }
    await sleep(dur("09-gnoweb") - 1800 - 2400);
    await c.stop();
  },
  async "10-outro"() {
    await page.goto("file://" + path.join(REPO, "demo", "endcard.html"));
    await sleep(1500);
    const c = await capture("10-outro");
    await sleep(6000);
    await c.stop();
  },
};

for (const [id, fn] of Object.entries(scenes)) {
  if (ONLY.length && !ONLY.includes(id)) continue;
  const t = Date.now();
  try { await fn(); console.log(id, "ok", ((Date.now() - t) / 1000).toFixed(1) + "s"); }
  catch (e) { console.log(id, "FAILED", e.message); }
}
await browser.close();
