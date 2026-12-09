import { useEffect, useRef, useState } from "react";

/** Odometer-style number: each digit rolls to its new value when the text changes. */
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

/** "flash-up" / "flash-down" for a moment after a value changes, so a ticking price reads as movement. */
export function useFlash(value: number): string {
  const prev = useRef(value);
  const [cls, setCls] = useState("");
  useEffect(() => {
    if (value === prev.current) return;
    const up = value > prev.current;
    prev.current = value;
    setCls("");
    const r = requestAnimationFrame(() => setCls(up ? "flash-up" : "flash-down"));
    const t = setTimeout(() => setCls(""), 1300);
    return () => { cancelAnimationFrame(r); clearTimeout(t); };
  }, [value]);
  return cls;
}

/** Writes the scroll offset into --sy on the element, for a painting that drifts slower than the page. */
export function useParallax(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => ref.current?.style.setProperty("--sy", String(Math.min(window.scrollY, 1200))));
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, [ref]);
}

/** Adds .in to [data-reveal] elements as they scroll into view (once each). */
export function useReveal(deps: unknown[] = []) {
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>("[data-reveal]:not(.in)")];
    if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
