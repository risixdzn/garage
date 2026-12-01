import * as React from "react";
import { cn } from "@/lib/utils";
import { Input } from "./input";

/**
 * The phone's own date picker. An empty date field is a blank box on iPhone,
 * so when there is no date yet it says so.
 */
const DateInput = React.forwardRef<HTMLInputElement, Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & { emptyText: string }>(
  ({ className, emptyText, value, ...props }, ref) => (
    <div className={cn("relative", className)}>
      <Input
        ref={ref}
        type="date"
        value={value}
        max="9999-12-31"
        className={cn("w-full min-w-0 px-2", !value && "text-transparent")}
        {...props}
      />
      {!value && (
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-base text-muted-foreground">{emptyText}</span>
      )}
    </div>
  ),
);
DateInput.displayName = "DateInput";

export { DateInput };
