import * as React from "react";
import { cn } from "@/lib/utils";

/** What a screen shows when there is nothing to list yet: an icon, a title, a sentence, and the way forward. */
export function Empty(props: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-4 rounded-lg border border-dashed px-6 py-12 text-center", props.className)}>
      <div className="flex h-12 w-12 items-center justify-center rounded-md border bg-muted text-foreground">{props.icon}</div>
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold">{props.title}</h2>
        <p className="max-w-xs text-sm text-muted-foreground">{props.description}</p>
      </div>
      {props.children}
    </div>
  );
}
