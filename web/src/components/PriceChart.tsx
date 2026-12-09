import {
  CandlestickSeries, ColorType, createChart, createSeriesMarkers, HistogramSeries, LineSeries, LineType,
  type IChartApi, type IPriceLine, type ISeriesApi, type ISeriesMarkersPluginApi, type SeriesMarker, type Time, type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";
import { PERP_META } from "../config";
import { chartData, type Candle, type Fill, type PerpPosition, type PricePoint } from "../lib/perp";

const FRAMES = [
  { label: "1m", sec: 60 },
  { label: "5m", sec: 300 },
  { label: "15m", sec: 900 },
  { label: "1h", sec: 3600 },
];

function css(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function fmt(v: number, d: number) {
  return v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function PriceChart({ symbol, theme, fills, positions, livePrice }: {
  symbol: string; theme: string; fills: Fill[]; positions: PerpPosition[]; livePrice: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const candleS = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const markS = useRef<ISeriesApi<"Line"> | null>(null);
  const volS = useRef<ISeriesApi<"Histogram"> | null>(null);
  const markers = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const lines = useRef<IPriceLine[]>([]);
  const [frame, setFrame] = useState(() => Number(localStorage.getItem("hearth:frame")) || 300);
  const [data, setData] = useState<{ candles: Candle[]; source: string; mark: PricePoint[] } | null>(null);
  const [hover, setHover] = useState<Candle | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const meta = PERP_META[symbol];

  // create chart per theme
  useEffect(() => {
    if (!box.current) return;
    const ink3 = css("--ink-3"), line = css("--line"), long = css("--long"), short = css("--short"), ember = css("--ember");
    const c = createChart(box.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: ink3, fontFamily: css("--ui"), fontSize: 11 },
      grid: { vertLines: { color: line }, horzLines: { color: line } },
      rightPriceScale: { borderColor: line },
      timeScale: { borderColor: line, timeVisible: true, secondsVisible: false, rightOffset: 6 },
      crosshair: { mode: 0 },
    });
    candleS.current = c.addSeries(CandlestickSeries, {
      upColor: long, downColor: short, borderVisible: false, wickUpColor: long, wickDownColor: short,
      priceLineColor: ember,
    });
    markS.current = c.addSeries(LineSeries, {
      color: ember, lineWidth: 2, lineType: LineType.WithSteps, priceLineVisible: false, lastValueVisible: true,
      crosshairMarkerVisible: false, title: "Mark",
    });
    volS.current = c.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    c.priceScale("vol").applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    markers.current = createSeriesMarkers(candleS.current, []);
    c.subscribeCrosshairMove((p) => {
      const d = p.seriesData.get(candleS.current!) as Candle | undefined;
      setHover(d && "open" in d ? d : null);
    });
    chart.current = c;
    return () => {
      c.remove();
      chart.current = null;
      lines.current = [];
    };
  }, [theme]);

  // load data
  useEffect(() => {
    let live = true;
    setData(null);
    setErr(null);
    // drop the previous market's series right away so stale candles never show under the new symbol
    candleS.current?.setData([]);
    markS.current?.setData([]);
    volS.current?.setData([]);
    markers.current?.setMarkers([]);
    const load = () =>
      chartData(symbol, frame)
        .then((d) => live && setData(d))
        .catch((e) => live && setErr(e?.message ?? String(e)));
    load();
    const t = setInterval(load, 20_000);
    return () => { live = false; clearInterval(t); };
  }, [symbol, frame]);

  // push data into series
  useEffect(() => {
    if (!data || !candleS.current) return;
    const d = meta.digits;
    const pf = { type: "price" as const, precision: d, minMove: 1 / 10 ** d };
    candleS.current.applyOptions({ priceFormat: pf });
    markS.current!.applyOptions({ priceFormat: pf });
    const candles = data.candles.map((c) => ({ ...c, time: c.time as UTCTimestamp }));
    candleS.current.setData(candles);
    const first = candles[0]?.time ?? 0;
    const mark = data.mark.filter((p) => p.time >= first);
    if (livePrice > 0) mark.push({ time: Math.floor(Date.now() / 1000), price: livePrice / 1e8 });
    const dedup = new Map<number, number>();
    mark.forEach((p) => dedup.set(p.time, p.price));
    markS.current!.setData([...dedup].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ time: t as UTCTimestamp, value: v })));
  }, [data, theme, livePrice, meta.digits]);

  // fills: markers + Emberhall volume
  const mine = useMemo(() => fills.filter((f) => f.market === symbol), [fills, symbol]);
  useEffect(() => {
    if (!data || !volS.current || !markers.current) return;
    const long = css("--long"), short = css("--short"), ember = css("--ember");
    const first = data.candles[0]?.time ?? 0;
    const vol = new Map<number, { v: number; buy: number }>();
    const ms: SeriesMarker<Time>[] = [];
    for (const f of [...mine].reverse()) {
      if (f.time < first) continue;
      const b = Math.floor(f.time / frame) * frame;
      const buy = (f.kind === "open") === f.long;
      const e = vol.get(b) ?? { v: 0, buy: 0 };
      e.v += f.size / 1e6;
      e.buy += buy ? f.size / 1e6 : 0;
      vol.set(b, e);
      const liq = f.kind === "liquidate";
      ms.push({
        time: b as UTCTimestamp,
        position: buy ? "belowBar" : "aboveBar",
        color: liq ? ember : buy ? long : short,
        shape: liq ? "circle" : buy ? "arrowUp" : "arrowDown",
        size: 0.6,
        text: liq ? "liq" : f.kind === "tp" ? "tp" : f.kind === "sl" ? "sl" : "",
      });
    }
    volS.current.setData(
      [...vol].sort((a, b) => a[0] - b[0]).map(([t, e]) => ({
        time: t as UTCTimestamp, value: e.v, color: (e.buy * 2 >= e.v ? long : short) + "66",
      })),
    );
    markers.current.setMarkers(ms.slice(-80));
  }, [data, mine, frame, theme]);

  // my position lines
  useEffect(() => {
    const s = candleS.current;
    if (!s) return;
    lines.current.forEach((l) => s.removePriceLine(l));
    lines.current = [];
    const long = css("--long"), short = css("--short"), warn = css("--warn");
    for (const p of positions.filter((p) => p.market === symbol)) {
      lines.current.push(s.createPriceLine({ price: p.entryPrice / 1e8, color: p.long ? long : short, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: `#${p.id} ${p.long ? "long" : "short"}` }));
      if (p.liqPrice > 0) lines.current.push(s.createPriceLine({ price: p.liqPrice / 1e8, color: warn, lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: `#${p.id} liq` }));
    }
  }, [positions, symbol, theme, data]);

  const last = data?.candles[data.candles.length - 1];
  const shown = hover ?? last;
  return (
    <div className="panel chart">
      <div className="chart-tools">
        {FRAMES.map((f) => (
          <button key={f.sec} className={frame === f.sec ? "on" : ""} onClick={() => { setFrame(f.sec); localStorage.setItem("hearth:frame", String(f.sec)); }}>
            {f.label}
          </button>
        ))}
        <span className="src">
          <span><i className="legend-line" style={{ background: "var(--ember)" }} />Mark (on-chain oracle)</span>
          <span>{data?.source ?? "Loading"}</span>
        </span>
      </div>
      <div className="chart-box">
        {shown && (
          <div className="ohlc num">
            <span>O {fmt(shown.open, meta.digits)}</span>
            <span>H {fmt(shown.high, meta.digits)}</span>
            <span>L {fmt(shown.low, meta.digits)}</span>
            <span className={shown.close >= shown.open ? "long" : "short"}>C {fmt(shown.close, meta.digits)}</span>
          </div>
        )}
        {!data && <div className={`loading ${err ? "" : "pulse"}`}>{err ? `Chart data unavailable: ${err}` : "Loading chart…"}</div>}
        <div ref={box} style={{ position: "absolute", inset: 0 }} />
      </div>
      <div className="chart-foot">
        <span>Arrows are Emberhall fills; bars underneath are Emberhall volume.</span>
        <span>Charts by TradingView Lightweight Charts</span>
      </div>
    </div>
  );
}
