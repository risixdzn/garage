/** A number in a box with its label and an optional hint; use inside a <dl>. */
export function Stat(props: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-lg border p-4">
      <dt className="text-xs text-muted-foreground">{props.label}</dt>
      <dd>
        {/* a little smaller on narrow phones, so large numbers stay inside the box; a huge one breaks rather than spill out */}
        <span className="block font-display text-base font-semibold tabular-nums [overflow-wrap:anywhere] min-[360px]:text-lg min-[375px]:text-xl">
          {props.value}
        </span>
        {props.hint && <span className="block text-xs text-muted-foreground">{props.hint}</span>}
      </dd>
    </div>
  );
}
