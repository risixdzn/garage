import type { CategoryAmount, SpentOn } from "@/domain/expenses";
import { COST_TYPE_ICONS } from "@/features/costs/cost-types";
import { useFormat } from "@/i18n/use-format";
import { useSpentOnName } from "./use-spent-on-name";

/** Where the period's money went, by category and kind of running cost: the amount, its share, and a bar against the biggest. */
export function CategoryList(props: { categories: CategoryAmount[]; total: number }) {
  const format = useFormat();
  const nameOf = useSpentOnName();
  const biggest = Math.max(0, ...props.categories.map((each) => each.amount));
  // a share that rounds to nothing still is something
  const share = (ratio: number) => (ratio > 0 && ratio < 0.005 ? "<" + format.percent(0.01) : format.percent(ratio));
  return (
    <ul className="space-y-2.5 rounded-lg border p-4">
      {props.categories.map((each) => (
        <li key={keyOf(each.on)} className="min-w-0">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-1.5">
              {each.on.kind === "cost" && <CostIcon on={each.on} />}
              <span className="truncate">{nameOf(each.on)}</span>
            </span>
            <span className="shrink-0 tabular-nums">
              {format.money(each.amount)}
              {props.total > 0 && <span className="ml-1.5 text-xs text-muted-foreground">{share(each.amount / props.total)}</span>}
            </span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: biggest > 0 ? `${(100 * Math.max(0, each.amount)) / biggest}%` : 0 }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Each row once: a category by its name ("" being the uncategorised one), a kind of cost by its kind. */
function keyOf(on: SpentOn): string {
  return on.kind === "cost" ? "cost:" + on.type : "category:" + on.name;
}

function CostIcon({ on }: { on: Extract<SpentOn, { kind: "cost" }> }) {
  const Icon = COST_TYPE_ICONS[on.type];
  return <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />;
}
