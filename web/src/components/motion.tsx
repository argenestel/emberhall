import { useEffect, useRef } from "react";

/* ------------------------------------------------------------------ embers */

export type Tone = "ember" | "long" | "short" | "moon";

export interface SparkOpts {
  x: number; // viewport px
  y: number;
  n?: number; // number of sparks
  spread?: number; // px horizontal jitter
  power?: number; // initial upward speed multiplier
  label?: string; // one labelled spark carries this text
  tone?: Tone;
}

const COLORS: Record<Tone, [number, number, number][]> = {
  ember: [[255, 196, 110], [242, 155, 60], [214, 96, 44]],
  long: [[176, 236, 168], [140, 207, 138], [255, 214, 140]],
  short: [[255, 150, 120], [232, 106, 82], [200, 70, 50]],
  moon: [[214, 224, 250], [169, 184, 220], [255, 220, 170]],
};

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Throws sparks from a point on screen. Safe to call from anywhere. */
export function sparks(o: SparkOpts) {
  if (reduced()) return;
  window.dispatchEvent(new CustomEvent("hearth:sparks", { detail: o }));
}

/** Sparks from the centre-top of an element. */
export function sparksFrom(el: Element | null, o: Omit<SparkOpts, "x" | "y"> = {}) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  sparks({ x: r.left + r.width / 2, y: r.top + r.height / 2, spread: r.width / 3, ...o });
}

interface P {
  x: number; y: number; vx: number; vy: number; life: number; max: number; size: number;
  c: [number, number, number]; label?: string; seed: number;
}

/** One full-screen canvas for every spark in the app. Mount once. */
export function EmberLayer() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    let ps: P[] = [];
    let raf = 0;
    let last = performance.now();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = () => {
      cv.width = innerWidth * dpr;
      cv.height = innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const font = getComputedStyle(document.documentElement).getPropertyValue("--ui") || "sans-serif";

    const add = (e: Event) => {
      const o = (e as CustomEvent<SparkOpts>).detail;
      const pal = COLORS[o.tone ?? "ember"];
      const n = o.n ?? 12;
      for (let i = 0; i < n; i++) {
        const power = (o.power ?? 1) * (0.6 + Math.random() * 0.9);
        ps.push({
          x: o.x + (Math.random() - 0.5) * (o.spread ?? 20),
          y: o.y + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 60 * power,
          vy: -(40 + Math.random() * 90) * power,
          life: 0,
          max: 0.9 + Math.random() * 1.6,
          size: 1 + Math.random() * 2.4,
          c: pal[Math.floor(Math.random() * pal.length)],
          seed: Math.random() * 100,
        });
      }
      if (o.label) {
        ps.push({
          x: o.x, y: o.y, vx: (Math.random() - 0.5) * 14, vy: -26 - Math.random() * 10, life: 0, max: 5.2,
          size: 3, c: pal[0], label: o.label, seed: Math.random() * 100,
        });
      }
      if (ps.length > 900) ps = ps.slice(-900);
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    };

    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.globalCompositeOperation = "lighter";
      ps = ps.filter((p) => (p.life += dt) < p.max);
      for (const p of ps) {
        const k = p.life / p.max;
        // embers drift, curl and slow as they cool
        p.vx += Math.sin(t / 380 + p.seed) * (p.label ? 4 : 26) * dt;
        p.vy *= 1 - (p.label ? 0.15 : 0.6) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const a = (1 - k) * (0.65 + 0.35 * Math.sin(t / 60 + p.seed * 7));
        const [r, g, b] = p.c;
        if (p.label) {
          ctx.globalCompositeOperation = "source-over";
          const fade = Math.min(1, p.life * 3) * (1 - Math.max(0, (k - 0.6) / 0.4));
          ctx.font = `600 15px ${font}`;
          const left = p.x > innerWidth * 0.55; // keep the words on screen
          ctx.textAlign = left ? "right" : "left";
          const tx = p.x + (left ? -12 : 12);
          ctx.lineJoin = "round";
          ctx.lineWidth = 5;
          ctx.strokeStyle = `rgba(8,10,18,${fade * 0.75})`;
          ctx.strokeText(p.label, tx, p.y + 6);
          ctx.fillStyle = `rgba(255,244,222,${fade})`;
          ctx.shadowColor = `rgba(${r},${g},${b},${fade})`;
          ctx.shadowBlur = 14;
          ctx.fillText(p.label, tx, p.y + 6);
          ctx.fillStyle = `rgba(${r},${g},${b},${fade})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.globalCompositeOperation = "lighter";
          continue;
        }
        const s = p.size * (1 - k * 0.5);
        const grd = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 4);
        grd.addColorStop(0, `rgba(${r},${g},${b},${a})`);
        grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(p.x, p.y, s * 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255,${Math.min(255, g + 60)},${Math.min(255, b + 80)},${a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.6, s * 0.7), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      raf = ps.length ? requestAnimationFrame(tick) : 0;
      if (!raf) ctx.clearRect(0, 0, innerWidth, innerHeight);
    };

    window.addEventListener("hearth:sparks", add);
    window.addEventListener("resize", size);
    return () => {
      window.removeEventListener("hearth:sparks", add);
      window.removeEventListener("resize", size);
      cancelAnimationFrame(raf);
    };
  }, []);
  return <canvas ref={ref} className="ember-layer" aria-hidden />;
}

/** Keeps a slow trickle of sparks rising from an element (e.g. a fireplace in a painting). */
export function useAmbientSparks(ref: React.RefObject<HTMLElement | null>, perSecond = 3, active = true) {
  useEffect(() => {
    if (!active || reduced()) return;
    const id = setInterval(() => {
      const el = ref.current;
      if (!el || document.hidden) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      sparks({ x: r.left + Math.random() * r.width, y: r.top + r.height * (0.5 + Math.random() * 0.5), n: 2, spread: 6, power: 1.1 });
    }, 1000 / perSecond);
    return () => clearInterval(id);
  }, [ref, perSecond, active]);
}

/* ------------------------------------------------------------------ rolling digits */

/** Renders text whose digits roll to their new value like an odometer. */
export function Roll({ text, className = "" }: { text: string; className?: string }) {
  const chars = [...text];
  return (
    <span className={`roll ${className}`} aria-label={text} role="text">
      {chars.map((ch, i) => {
        const key = chars.length - i; // stable from the right, so units keep their wheel
        if (!/\d/.test(ch)) return <span key={key} className="roll-c" aria-hidden>{ch}</span>;
        return (
          <span key={key} className="roll-d" aria-hidden>
            <span style={{ transform: `translateY(${-Number(ch)}em)` }}>
              {"0123456789".split("").map((d) => <span key={d}>{d}</span>)}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/* ------------------------------------------------------------------ firelight */

/** Flares the app's firelight warm on an uptick and cool on a downtick. */
export function stoke(dir: "up" | "down") {
  const root = document.documentElement;
  root.style.setProperty("--heat", dir === "up" ? "1" : "0.15");
  root.style.setProperty("--chill", dir === "down" ? "1" : "0");
  window.clearTimeout((stoke as any).t);
  (stoke as any).t = window.setTimeout(() => {
    root.style.setProperty("--heat", "0.5");
    root.style.setProperty("--chill", "0");
  }, 1600);
}
