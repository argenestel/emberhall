import type { ReactNode } from "react";

/** Page header: a painted strip (slowly drifting) with the page title and one sentence of live numbers. */
export function Banner({ art, focus = "50% 50%", title, children }: { art: string; focus?: string; title: string; children: ReactNode }) {
  return (
    <header className="pagehead">
      <div className="ph-img" style={{ backgroundImage: `url(art/${art})`, backgroundPosition: focus }} aria-hidden />
      <div className="ph-text">
        <h1>{title}</h1>
        <p>{children}</p>
      </div>
    </header>
  );
}
