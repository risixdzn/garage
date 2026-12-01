import * as React from "react";
import { cn } from "@/lib/utils";

/** An amount field with the currency symbol shown in front, so a price reads as a price. */
const MoneyInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { symbol: string }>(
  ({ className, symbol, ...props }, ref) => (
    <div
      className={cn("flex h-11 w-full items-center rounded-md border border-input focus-within:ring-1 focus-within:ring-ring", className)}
    >
      <span className="select-none pl-3 text-base text-muted-foreground" aria-hidden>
        {symbol}
      </span>
      <input
        ref={ref}
        inputMode="decimal"
        className="h-full w-full min-w-0 appearance-none bg-transparent px-2 text-base placeholder:text-muted-foreground focus:outline-none"
        {...props}
      />
    </div>
  ),
);
MoneyInput.displayName = "MoneyInput";

export { MoneyInput };
