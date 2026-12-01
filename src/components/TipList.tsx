import { CaretRight, Lightbulb, type Icon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface Tip {
  key: string;
  /** A short line above the text, such as the car it is about. */
  lead?: string;
  text: string;
  /** A bulb unless said otherwise. */
  icon?: Icon;
  href?: string;
  onPick?: () => void;
}

/**
 * A short list of things worth knowing or doing, each a line with an icon. A
 * line with somewhere to go is a link (`href`) or a button (`onPick`), and
 * shows it with an arrow at its end.
 */
export function TipList(props: { items: Tip[] }) {
  return (
    <ul className="divide-y rounded-lg border">
      {props.items.map((item) => {
        const TipIcon = item.icon || Lightbulb;
        const leadsSomewhere = item.href !== undefined || item.onPick !== undefined;
        const inner = (
          <>
            <TipIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 break-words">
              {item.lead && <span className="block truncate text-xs text-muted-foreground">{item.lead}</span>}
              {item.text}
            </span>
            {leadsSomewhere && <CaretRight className="h-4 w-4 shrink-0 self-center text-muted-foreground" />}
          </>
        );
        const className = "flex w-full items-start gap-2.5 px-3 py-2.5 text-left text-sm";
        return (
          <li key={item.key}>
            {item.href ? (
              <a href={item.href} className={cn(className, "active:bg-accent")}>
                {inner}
              </a>
            ) : item.onPick ? (
              <button type="button" onClick={item.onPick} className={cn(className, "active:bg-accent")}>
                {inner}
              </button>
            ) : (
              <p className={className}>{inner}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
