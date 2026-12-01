import * as React from "react";
import { cn } from "@/lib/utils";
import { Label } from "./label";

/** A label, the control, and a one-line description of what the field is for. */
export function Field(props: { id?: string; label: string; description?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("grid gap-1.5", props.className)}>
      <Label htmlFor={props.id}>{props.label}</Label>
      {props.children}
      {props.description && <p className="text-xs text-muted-foreground">{props.description}</p>}
    </div>
  );
}
