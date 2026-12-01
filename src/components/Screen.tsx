import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A whole screen: centred, clear of the notch at the top and of the bottom bar. */
export function Screen(props: { children: ReactNode; compactTop?: boolean }) {
  return (
    <main
      className={cn(
        "mx-auto min-h-dvh max-w-2xl px-4 pb-32",
        props.compactTop ? "pt-[calc(env(safe-area-inset-top)+0.5rem)]" : "pt-[calc(env(safe-area-inset-top)+1rem)]",
      )}
    >
      {props.children}
    </main>
  );
}

/** A screen's big title, with one line saying what the screen is for where that helps. */
export function ScreenHeader(props: { title: string; description?: string }) {
  return (
    <header className="mb-6">
      <h1 className="font-display text-3xl font-bold tracking-tight">{props.title}</h1>
      {props.description && <p className="text-sm text-muted-foreground">{props.description}</p>}
    </header>
  );
}
