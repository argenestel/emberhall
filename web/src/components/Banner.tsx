import type { ReactNode } from "react";

/** Page header: a title and one sentence that states what the page holds, with live numbers. */
export function Banner({ title, children }: { art?: string; focus?: string; title: string; children: ReactNode }) {
  return (
    <header className="pagehead">
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  );
}
