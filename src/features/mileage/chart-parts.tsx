import type { ReactNode } from "react";

/** With more points than this in view, a line has no dots. */
export const MAX_DOTS = 40;

/** What a chart is waiting for, in its place. */
export function ChartHint(props: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{props.children}</p>;
}
