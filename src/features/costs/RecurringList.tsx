import { useTranslation } from "react-i18next";
import type { Cost, Recurring } from "@/domain/costs";
import { useFormat } from "@/i18n/use-format";
import { COST_TYPE_ICONS } from "./cost-types";
import { recurringRows, type RecurringRow } from "./recurring-list";

/**
 * The recurring costs, each with what it costs, how often, and its next
 * payment; the ones that ended come last. Tapping one opens it.
 */
export function RecurringList(props: {
  recurring: Recurring[];
  costs: Cost[];
  today: string;
  carNames?: Map<number, string>;
  onOpen: (recurring: Recurring) => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();

  function howOften(months: number[]) {
    if (months.length === 12) return t("costs.list.everyMonth");
    if (months.length === 1) return t("costs.list.onceAYear");
    return t("costs.list.timesAYear", { n: months.length });
  }

  function when(row: RecurringRow) {
    if (row.endedOn) return t("costs.list.ended", { day: format.day(row.endedOn) });
    const next = row.next ? t("costs.list.next", { day: format.day(row.next) }) : t("costs.list.noNext");
    return row.recurring.end ? next + " · " + t("costs.list.until", { day: format.day(row.recurring.end) }) : next;
  }

  return (
    <ul className="divide-y rounded-lg border">
      {recurringRows(props.recurring, props.costs, props.today).map((row) => {
        const { recurring } = row;
        const Icon = COST_TYPE_ICONS[recurring.type];
        return (
          <li key={recurring.id}>
            <button
              type="button"
              onClick={() => props.onOpen(recurring)}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-accent"
            >
              <Icon className={row.endedOn ? "h-5 w-5 shrink-0 text-muted-foreground" : "h-5 w-5 shrink-0"} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {[t(`costType.${recurring.type}`), recurring.note].filter(Boolean).join(" · ")}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[when(row), props.carNames?.get(recurring.carId)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm tabular-nums">{format.money(recurring.amount)}</span>
                <span className="block text-xs text-muted-foreground">{howOften(recurring.months)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
