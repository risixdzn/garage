import { Nut } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { ExpenseRecord, Period } from "@/domain/expenses";
import { COST_TYPE_ICONS } from "@/features/costs/cost-types";
import { useFormat } from "@/i18n/use-format";
import { useGrowingList } from "@/lib/use-growing-list";
import { useSpentOnName } from "./use-spent-on-name";

/**
 * The period's expenses one by one, the newest first; grouped by month when
 * the period is longer than one. Tapping one opens it (its modification, its
 * payment). Drawn a page at a time, as it can be long.
 */
export function RecordList(props: {
  records: ExpenseRecord[];
  period: Period;
  carNames?: Map<number, string>;
  onOpen: (record: ExpenseRecord) => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  // starts over for another period, not when a record changes (saving one from here keeps the place)
  const { count, more, marker } = useGrowingList(props.records.length, props.period);
  const monthOf = (record: ExpenseRecord) => (record.day ? record.day.slice(0, 7) : "");
  const groups: { month: string; records: ExpenseRecord[] }[] = [];
  for (const record of props.records.slice(0, count)) {
    const last = groups[groups.length - 1];
    if (last && last.month === monthOf(record)) last.records.push(record);
    else groups.push({ month: monthOf(record), records: [record] });
  }
  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <section key={group.month} className="space-y-1.5">
          {props.period.kind !== "month" && (
            <h3 className="text-xs font-medium text-muted-foreground first-letter:uppercase">
              {group.month ? format.month(group.month, { month: "long", year: "numeric" }) : t("expenses.records.undated")}
            </h3>
          )}
          <ul className="divide-y rounded-lg border">
            {group.records.map((record, i) => (
              <li key={keyOf(record) + ":" + i}>
                <RecordLine record={record} car={props.carNames?.get(record.carId)} onOpen={props.onOpen} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {more && <div ref={marker} className="h-24" aria-hidden />}
    </div>
  );
}

function RecordLine(props: { record: ExpenseRecord; car?: string; onOpen: (record: ExpenseRecord) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const nameOf = useSpentOnName();
  const { record } = props;
  const { source } = record;
  const Icon = record.on.kind === "cost" ? COST_TYPE_ICONS[record.on.type] : Nut;
  const title = source.kind === "mod" ? source.mod.name : nameOf(record.on);
  const detail = source.kind === "mod" ? source.label : source.kind === "cost" ? source.cost.note : source.payment.recurring.note;
  const volume = source.kind === "cost" && source.cost.liters !== undefined ? format.volume(source.cost.liters) : "";
  const when = record.day ? format.day(record.day) : t("expenses.records.noDate");
  const skipped = source.kind === "cost" && source.cost.skipped === true;
  return (
    <button
      type="button"
      onClick={() => props.onOpen(record)}
      className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-accent"
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {[
            detail,
            volume,
            when,
            skipped ? t("expenses.records.notPaid") : record.recurring ? t("expenses.records.recurring") : "",
            props.car,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <span className="shrink-0 text-sm tabular-nums">{format.money(record.amount)}</span>
    </button>
  );
}

/** A stable key for a record among the others: what it comes from. */
function keyOf(record: ExpenseRecord): string {
  const { source } = record;
  if (source.kind === "mod") return "mod:" + source.mod.id;
  if (source.kind === "cost") return "cost:" + source.cost.id;
  return "due:" + source.payment.recurring.id + "@" + source.payment.due;
}
