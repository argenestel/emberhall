import type { ReactNode } from "react";

/** Page header: a painted strip with the page title and one sentence of live numbers. */
export function Banner({ art, focus = "50% 50%", title, children }: { art: string; focus?: string; title: string; children: ReactNode }) {
  return (
    <header className="pagehead" style={{ backgroundImage: `url(art/${art})`, backgroundPosition: focus }}>
      <div>
        <h1>{title}</h1>
        <p>{children}</p>
      </div>
    </header>
  );
}
