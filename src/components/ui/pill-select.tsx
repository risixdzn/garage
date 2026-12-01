import type { ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface PillOption {
  value: string;
  label: string;
}

/**
 * A small pill that opens the phone's own picker. The pill shows `children`
 * (what is chosen now) and is filled in when `active`; `label` says what it
 * picks, for screen readers.
 */
export function PillSelect(props: {
  label: string;
  value: string;
  options: PillOption[];
  onChange: (value: string) => void;
  icon?: ReactNode;
  active?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("relative inline-flex min-w-0 items-center", props.className)}>
      <span className="sr-only">{props.label}</span>
      <span
        className={cn(
          "pointer-events-none flex h-9 min-w-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium",
          props.active && "border-primary bg-primary text-primary-foreground",
        )}
      >
        {props.icon}
        <span className="truncate">{props.children}</span>
        <CaretDown className={cn("h-3.5 w-3.5 shrink-0", !props.active && "text-muted-foreground")} />
      </span>
      <select
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      >
        {props.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
