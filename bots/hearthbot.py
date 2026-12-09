#!/usr/bin/env python3
"""Emberhall market bots.

Runs, in one process:
  * feeder  - publishes BTC/ETH (Coinbase), GNOT (CoinGecko), HUSD ($1) and a
              synthetic HLUM price to the Emberhall oracle when prices move.
  * keeper  - liquidates under-margined perp positions and fills triggered
              take-profit / stop-loss orders, earning the fees.
  * traders - four bots with different temperaments that open and close
              leveraged perp positions, plus a little lending pool activity.

Every transaction is simulated first and then broadcast with the simulated gas
plus a margin, so the bots pay only what the chain charges. Standard library
only; signing is done by the gnokey binary.
"""
import base64
import json
import logging
import math
import os
import random
import re
import subprocess
import threading
import time
import urllib.request
from collections import deque

NS = os.environ.get("HEARTH_NS", "g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf")
RPC = os.environ.get("GNO_RPC", "https://rpc.onyx.testnets.gno.land:443")
CHAIN = os.environ.get("GNO_CHAIN_ID", "onyx-1")
PASS_FILE = os.environ.get("BOT_PASS_FILE", "/root/.config/hearth/bots.pass")
STATE_DIR = os.environ.get("BOT_STATE_DIR", "/var/lib/hearth-bots")
# mean minutes between actions of one trading bot
TRADE_EVERY_MIN = float(os.environ.get("TRADE_EVERY_MIN", "30"))
# feeder: push when a price moved this much (fraction) ...
PUSH_MOVE = float(os.environ.get("PUSH_MOVE", "0.003"))
# ... but no more often than this, and at least this often (seconds)
PUSH_MIN_GAP = int(os.environ.get("PUSH_MIN_GAP", "90"))
PUSH_HEARTBEAT = int(os.environ.get("PUSH_HEARTBEAT", "840"))
MIN_GNOT = int(os.environ.get("MIN_GNOT", "300000"))  # ugnot; bots idle below this

ORACLE = f"gno.land/r/{NS}/hearth/oracle"
PERP = f"gno.land/r/{NS}/hearth/perp"
POOL = f"gno.land/r/{NS}/hearth/pool"
HUSD = f"gno.land/r/{NS}/hearth/husd"
HUSD_KEY = HUSD + ".HUSD"
HLUM_KEY = f"gno.land/r/{NS}/hearth/hlum.HLUM"
PRICE_SCALE = 10**8
USD = 10**6

log = logging.getLogger("hearth")


# ---------------------------------------------------------------------------
# chain access

class TxError(Exception):
    pass


def abci(path, data=""):
    body = json.dumps({
        "jsonrpc": "2.0", "id": 1, "method": "abci_query",
        "params": {"path": path, "data": base64.b64encode(data.encode()).decode()},
    }).encode()
    req = urllib.request.Request(RPC, body, {"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        resp = json.load(r)["result"]["response"]["ResponseBase"]
    if resp.get("Error"):
        raise TxError((resp.get("Log") or "query failed").splitlines()[0])
    raw = resp.get("Data")
    return base64.b64decode(raw).decode() if raw else ""


def qeval(pkg, expr):
    return abci("vm/qeval", f"{pkg}.{expr}")


def qjson(pkg, expr):
    raw = qeval(pkg, expr)
    m = re.match(r'^\("(.*)" string\)\s*$', raw, re.S)
    if not m:
        raise TxError("unexpected qeval result: " + raw[:80])
    s = re.sub(r"\\x([0-9a-fA-F]{2})", lambda g: "\\u00" + g.group(1), m.group(1))
    return json.loads(json.loads('"' + s + '"'))


def qint(pkg, expr):
    m = re.match(r"^\((-?\d+) \w+\)", qeval(pkg, expr))
    return int(m.group(1)) if m else 0


def ugnot(addr):
    m = re.search(r"(\d+)ugnot", abci(f"bank/balances/{addr}"))
    return int(m.group(1)) if m else 0


_password = None


def password():
    global _password
    if _password is None:
        with open(PASS_FILE) as f:
            _password = f.read().strip()
    return _password


def gnokey(args, timeout=90):
    # every gnokey process opens the shared keybase; with many bots two can collide on its lock
    for attempt in range(6):
        p = subprocess.run(["gnokey"] + args, input=password() + "\n", capture_output=True,
                           text=True, timeout=timeout)
        out = p.stdout + p.stderr
        if "resource temporarily unavailable" not in out:
            return p.returncode, out
        time.sleep(0.4 + random.random() * 1.6 * (attempt + 1))
    return p.returncode, out


def tx_error(out):
    for line in out.splitlines():
        line = line.strip()
        for pat in (r"panic: (.*)", r"Data: (.*)", r"--= Error =--", r"Msg Traces:"):
            m = re.match(pat, line)
            if m and m.groups():
                return m.group(1)[:200]
    return out.strip().splitlines()[-1][:200] if out.strip() else "unknown error"


def call(key, pkg, fn, *args, send=None):
    """Simulate, then broadcast with the simulated gas. Returns gnokey output."""
    base = ["maketx", "call", "-pkgpath", pkg, "-func", fn]
    for a in args:
        base += ["-args", str(a)]
    if send:
        base += ["-send", send]
    tail = ["-chainid", CHAIN, "-remote", RPC, "-insecure-password-stdin", key]
    code, out = gnokey(base + ["-gas-wanted", "80000000", "-gas-fee", "80000ugnot",
                               "-broadcast", "-simulate", "only"] + tail)
    m = re.search(r"GAS USED:\s+(\d+)", out)
    if code != 0 or not m or "OK!" not in out:
        raise TxError(tx_error(out))
    gas = int(int(m.group(1)) * 1.12) + 250_000
    code, out = gnokey(base + ["-gas-wanted", str(gas), "-gas-fee", f"{math.ceil(gas / 1000)}ugnot",
                               "-broadcast", "-simulate", "skip"] + tail)
    if code != 0 or "OK!" not in out:
        raise TxError(tx_error(out))
    return out


_addr = {}


def address_of(key):
    if key not in _addr:
        _, out = gnokey(["list"])
        for line in out.splitlines():
            m = re.match(r"\d+\. (\S+) .*addr: (g1[0-9a-z]+)", line)
            if m:
                _addr[m.group(1)] = m.group(2)
    return _addr[key]


# ---------------------------------------------------------------------------
# shared market state

class Prices:
    """Latest reference prices plus a few hours of history, per market."""

    def __init__(self):
        self.lock = threading.Lock()
        self.now = {}
        self.hist = {k: deque(maxlen=720) for k in ("BTC", "ETH", "SOL", "GNOT", "HLUM")}

    def set(self, sym, price):
        with self.lock:
            self.now[sym] = price
            self.hist[sym].append((time.time(), price))

    def get(self, sym):
        with self.lock:
            return self.now.get(sym)

    def change(self, sym, seconds):
        """Fractional change over the last `seconds`, or 0."""
        with self.lock:
            h = list(self.hist[sym])
        if len(h) < 2:
            return 0.0
        cutoff = time.time() - seconds
        past = next((p for t, p in h if t >= cutoff), h[0][1])
        return h[-1][1] / past - 1


PRICES = Prices()


def http_json(url):
    req = urllib.request.Request(url, headers={"user-agent": "hearth-bots/1.0"})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r)


def state_path(name):
    os.makedirs(STATE_DIR, exist_ok=True)
    return os.path.join(STATE_DIR, name)


def load_state(name, default):
    try:
        with open(state_path(name)) as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_state(name, value):
    tmp = state_path(name + ".tmp")
    with open(tmp, "w") as f:
        json.dump(value, f)
    os.replace(tmp, state_path(name))


# ---------------------------------------------------------------------------
# feeder

class Feeder(threading.Thread):
    """Samples prices every 20s and publishes them on chain when they move."""

    def __init__(self, key):
        super().__init__(daemon=True, name="feeder")
        self.key = key
        st = load_state("feeder.json", {})
        self.hlum = st.get("hlum", 4.0)
        self.gnot = st.get("gnot")
        self.gnot_at = 0
        self.last_push = st.get("last_push", 0)
        self.pushed = st.get("pushed", {})

    def sample(self):
        for sym in ("BTC", "ETH"):  # SOL is retired: not a gno.land asset
            try:
                PRICES.set(sym, float(http_json(f"https://api.exchange.coinbase.com/products/{sym}-USD/ticker")["price"]))
            except Exception as e:  # keep the last price
                log.warning("feeder: %s ticker: %s", sym, e)
        if time.time() - self.gnot_at > 180:
            try:
                self.gnot = float(http_json("https://api.coingecko.com/api/v3/simple/price?ids=gno-land&vs_currencies=usd")["gno-land"]["usd"])
                self.gnot_at = time.time()
            except Exception as e:
                log.warning("feeder: GNOT: %s", e)
        if self.gnot:
            PRICES.set("GNOT", self.gnot)
        # HLUM: mean-reverting walk around $4 with rare jumps, so liquidations happen.
        x = math.log(self.hlum / 4.0)
        x += -0.0008 * x + random.gauss(0, 0.0016)
        if random.random() < 1 / 1500:
            x += random.choice((-1, 1)) * random.uniform(0.03, 0.07)
        self.hlum = round(4.0 * math.exp(max(-0.6, min(0.6, x))), 4)
        PRICES.set("HLUM", self.hlum)
        save_state("feeder.json", {"hlum": self.hlum, "gnot": self.gnot, "last_push": self.last_push, "pushed": self.pushed})

    def due(self):
        age = time.time() - self.last_push
        if age >= PUSH_HEARTBEAT:
            return True
        if age < PUSH_MIN_GAP:
            return False
        for sym, last in self.pushed.items():
            p = PRICES.get(sym)
            # HLUM is synthetic and only needs coarse updates
            limit = PUSH_MOVE * 3 if sym == "HLUM" else PUSH_MOVE
            if p and abs(p / last - 1) >= limit:
                return True
        return False

    def push(self):
        keys = {"BTC": "BTC", "ETH": "ETH", "GNOT": "ugnot", "HLUM": HLUM_KEY}
        parts, pushed = [], {}
        for sym, key in keys.items():
            p = PRICES.get(sym)
            if p:
                parts.append(f"{key}={int(round(p * PRICE_SCALE))}")
                pushed[sym] = p
        parts.append(f"{HUSD_KEY}={PRICE_SCALE}")
        call(self.key, ORACLE, "SetPrices", ",".join(parts))
        self.pushed, self.last_push = pushed, time.time()
        log.info("feeder: pushed %s", " ".join(f"{s}={v:g}" for s, v in pushed.items()))

    def run(self):
        while True:
            try:
                self.sample()
                if self.due():
                    self.push()
            except Exception as e:
                log.error("feeder: %s", e)
            time.sleep(20)


# ---------------------------------------------------------------------------
# keeper

class Keeper(threading.Thread):
    def __init__(self, key):
        super().__init__(daemon=True, name="keeper")
        self.key = key

    def run(self):
        while True:
            try:
                for p in qjson(PERP, "OpenPositionsJSON(0, 200)"):
                    if p["liquidatable"]:
                        call(self.key, PERP, "Liquidate", p["id"])
                        log.info("keeper: liquidated #%s %s %s", p["id"], p["market"], "long" if p["long"] else "short")
                    elif p["trigger"]:
                        call(self.key, PERP, "ExecuteTrigger", p["id"])
                        log.info("keeper: filled %s on #%s", p["trigger"], p["id"])
            except Exception as e:
                log.warning("keeper: %s", e)
            time.sleep(25)


# ---------------------------------------------------------------------------
# traders

PERSONAS = {
    # name: markets weights, leverage range, margin range (HUSD), style
    # gno.land tokens first: GNOT is the main market, HLUM the GRC20 test token; BTC and ETH only now and then
    "bot-ember": ({"GNOT": 7, "HLUM": 2, "BTC": 1}, (5, 15), (60, 400), "momentum"),
    "bot-ash": ({"GNOT": 8, "HLUM": 2}, (3, 8), (80, 500), "contrarian"),
    "bot-cinder": ({"GNOT": 5, "HLUM": 4, "ETH": 1}, (10, 20), (20, 120), "degen"),
    "bot-flint": ({"GNOT": 7, "HLUM": 2, "BTC": 1}, (2, 4), (300, 1500), "swing"),
    "bot-tinder": ({"GNOT": 9, "HLUM": 1}, (3, 9), (40, 250), "momentum"),
    "bot-kindle": ({"GNOT": 5, "HLUM": 5}, (2, 6), (100, 600), "contrarian"),
    "bot-blaze": ({"GNOT": 8, "ETH": 1, "BTC": 1}, (4, 9), (150, 900), "swing"),
    "bot-pyre": ({"GNOT": 6, "HLUM": 3, "BTC": 1}, (5, 20), (20, 150), "degen"),
}
MAX_LEV = {"BTC": 25, "ETH": 25, "SOL": 20, "GNOT": 10, "HLUM": 10}


class Trader(threading.Thread):
    def __init__(self, key):
        super().__init__(daemon=True, name=key)
        self.key = key
        self.weights, self.lev, self.margin, self.style = PERSONAS[key]

    def setup(self):
        me = address_of(self.key)
        perp = re.search(r"g1[0-9a-z]+", qeval(PERP, "PerpAddress()")).group(0)
        pool = re.search(r"g1[0-9a-z]+", qeval(POOL, "PoolAddress()")).group(0)
        for spender in (perp, pool):
            if qint(HUSD, f'Allowance("{me}", "{spender}")') < 10**12:
                call(self.key, HUSD, "Approve", spender, 10**15)
                log.info("%s: approved %s", self.key, spender)
        return me

    def side(self, sym):
        m15 = PRICES.change(sym, 900)
        if self.style == "momentum":
            return m15 >= 0 if abs(m15) > 0.0008 else random.random() < 0.5
        if self.style == "contrarian":
            return m15 < 0 if abs(m15) > 0.0015 else random.random() < 0.5
        if self.style == "swing":
            return PRICES.change(sym, 3 * 3600) >= 0
        return random.random() < 0.55

    def open(self):
        syms = list(self.weights)
        sym = random.choices(syms, weights=[self.weights[s] for s in syms])[0]
        price = PRICES.get(sym)
        if not price:
            return
        long = self.side(sym)
        hi = min(self.lev[1], MAX_LEV[sym] - 1)
        lev = random.randint(min(self.lev[0], hi), hi)
        margin = random.randint(*self.margin)
        size = margin * lev
        tp = sl = 0
        if random.random() < 0.55:
            move = random.uniform(0.006, 0.03) * (1 if self.style != "degen" else 0.5)
            up, dn = price * (1 + move), price * (1 - move * random.uniform(0.5, 0.9))
            tp, sl = (up, dn) if long else (price * (1 - move), price * (1 + move * random.uniform(0.5, 0.9)))
            tp, sl = int(tp * PRICE_SCALE), int(sl * PRICE_SCALE)
            if random.random() < 0.3:
                sl = 0
        call(self.key, PERP, "OpenPosition", sym, "true" if long else "false",
             margin * USD, size * USD, tp, sl)
        log.info("%s: open %s %s %dx size $%d", self.key, "long" if long else "short", sym, lev, size)

    def manage(self, positions):
        p = random.choice(positions)
        roe = p["pnl"] / max(p["margin"], 1)
        if p["equity"] < p["margin"] * 0.45 and random.random() < 0.4:
            amt = int(p["margin"] * random.uniform(0.3, 0.8))
            call(self.key, PERP, "AddMargin", p["id"], amt)
            log.info("%s: add margin #%s $%.0f", self.key, p["id"], amt / USD)
            return
        if roe > 0.25 and random.random() < 0.5 and p["size"] > 40 * USD:
            call(self.key, PERP, "ClosePosition", p["id"], p["size"] // 2)
            log.info("%s: took half profit on #%s", self.key, p["id"])
            return
        call(self.key, PERP, "ClosePosition", p["id"], 0)
        log.info("%s: closed #%s %s pnl $%.2f", self.key, p["id"], p["market"], p["pnl"] / USD)

    def lend(self):
        """Occasional lending pool activity so the money market stays alive."""
        acct = qjson(POOL, f'AccountJSON("{self.me}")')
        supplied = next((x for x in acct.get("positions", []) if x["symbol"] == "HUSD" and x.get("supplied", 0) > 0), None)
        if supplied and random.random() < 0.5:
            call(self.key, POOL, "Withdraw", HUSD_KEY, 0)
            log.info("%s: lending withdraw HUSD", self.key)
        else:
            amt = random.randint(200, 2000) * USD
            call(self.key, POOL, "Supply", HUSD_KEY, amt)
            log.info("%s: lending supply %d HUSD", self.key, amt // USD)

    def run(self):
        time.sleep(random.uniform(20, 240))
        while True:
            try:
                self.me = self.setup()
                break
            except Exception as e:
                log.warning("%s: setup: %s", self.key, e)
                time.sleep(60)
        while True:
            try:
                gas = ugnot(self.me)
                positions = qjson(PERP, f'PositionsJSON("{self.me}")')
                # Opening locks a storage deposit (~0.6 GNOT); closing refunds most of it.
                if gas < MIN_GNOT * 3 and positions:
                    self.manage(positions)
                    time.sleep(600)
                    continue
                if gas < MIN_GNOT * 3:
                    log.warning("%s: low on GNOT (%.2f), idling", self.key, gas / 1e6)
                    time.sleep(1800)
                    continue
                r = random.random()
                if self.key in ("bot-flint", "bot-ash") and r < 0.07:
                    self.lend()
                elif positions and (len(positions) >= 3 or r < 0.5):
                    self.manage(positions)
                else:
                    self.open()
            except Exception as e:
                log.warning("%s: %s", self.key, e)
            time.sleep(random.expovariate(1 / (TRADE_EVERY_MIN * 60)) + 30)


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    log.info("hearth bots starting on %s (%s)", CHAIN, RPC)
    threads = [Feeder("feeder"), Keeper("keeper")] + [Trader(k) for k in PERSONAS]
    for t in threads:
        t.start()
    while True:
        time.sleep(60)
        dead = [t.name for t in threads if not t.is_alive()]
        if dead:
            log.error("threads died: %s", dead)
            raise SystemExit(1)


if __name__ == "__main__":
    main()
