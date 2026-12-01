import { cn } from "@/lib/utils";

/** Small tappable choices under a text field: one tap fills it in, typing still works. `selected` is the choice the field holds now, if any. */
export function Suggestions(props: {
  options: string[];
  selected?: string;
  onPick: (option: string) => void;
  prefix?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-wrap gap-1.5", props.className)}>
      {props.options.map((option) => {
        const on = option === props.selected;
        return (
          <button
            key={option}
            type="button"
            onClick={() => props.onPick(option)}
            aria-pressed={on}
            className={cn(
              "inline-flex h-8 max-w-full items-center rounded-full border px-3 text-xs font-medium transition-colors touch-manipulation",
              on ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent",
            )}
          >
            <span className="truncate">
              {props.prefix}
              {option}
            </span>
          </button>
        );
      })}
    </div>
  );
}
