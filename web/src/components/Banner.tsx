import type { ReactNode } from "react";

/** A strip of painting with the page's title and a sentence carrying its key numbers. */
export function Banner({ art, focus = "50% 50%", title, children }: { art: string; focus?: string; title: string; children: ReactNode }) {
  return (
    <header className="banner" style={{ ["--focus" as any]: focus }}>
      <img src={`art/${art}`} alt="" />
      <div>
        <h1>{title}</h1>
        <p>{children}</p>
      </div>
    </header>
  );
}
