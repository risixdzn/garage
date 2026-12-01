import { switchTo } from "@/app/router";
import { cn } from "@/lib/utils";

/**
 * The tabs of a screen, side by side. Each is a link to a route of its own, so
 * a tab can be opened directly; moving between them replaces the current page
 * instead of piling up in the phone's back.
 */
export function TabLinks<Tab extends string>(props: {
  label: string;
  tabs: readonly { tab: Tab; label: string; href: string }[];
  current: Tab;
  className?: string;
}) {
  return (
    <nav aria-label={props.label} className={cn("grid auto-cols-fr grid-flow-col border-b", props.className)}>
      {props.tabs.map(({ tab, label, href }) => {
        const on = tab === props.current;
        return (
          <a
            key={tab}
            href={href}
            aria-current={on ? "page" : undefined}
            onClick={(event) => {
              // only a plain tap: with a modifier key the browser opens the link its own way (a new tab, say)
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (!on) switchTo(href);
            }}
            className={cn(
              // underlined, so they don't read as one more of the choice bars the tabs have inside
              "-mb-px inline-flex h-11 min-w-0 items-center justify-center border-b-2 px-0.5 text-sm font-medium transition-colors touch-manipulation",
              on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="truncate">{label}</span>
          </a>
        );
      })}
    </nav>
  );
}
