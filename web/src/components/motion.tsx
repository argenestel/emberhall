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
