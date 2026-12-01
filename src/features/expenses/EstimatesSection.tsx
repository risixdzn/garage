import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ShowAllToggle } from "@/components/ShowAllToggle";
import type { EstimateRow, Estimates } from "@/domain/expenses";
import { versusEstimate, type Mod } from "@/domain/mod";
import { useFormat } from "@/i18n/use-format";

/** How many modifications show before "Show all". */
const FIRST_ROWS = 5;

/**
 * What was expected against what it cost: the totals, then the modifications
 * with the biggest differences first. Tapping one opens it.
 */
export function EstimatesSection(props: { estimates: Estimates; carNames?: Map<number, string>; onOpen: (mod: Mod) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [all, setAll] = useState(false);
  const { rows, estimated, actual } = props.estimates;
  if (rows.length === 0)
    return <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t("expenses.estimates.none")}</p>;
  const shown = all ? rows : rows.slice(0, FIRST_ROWS);
  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
        <span>{t("expenses.estimates.totals", { estimated: format.money(estimated), actual: format.money(actual) })}</span>
        <Change actual={actual} estimate={estimated} />
      </p>
      <ul className="divide-y rounded-lg border">
        {shown.map((row) => (
          <li key={row.mod.id}>
            <EstimateLine row={row} car={props.carNames?.get(row.mod.carId)} onOpen={props.onOpen} />
          </li>
        ))}
      </ul>
      {rows.length > FIRST_ROWS && <ShowAllToggle all={all} count={rows.length} onToggle={setAll} />}
    </div>
  );
}

function EstimateLine(props: { row: EstimateRow; car?: string; onOpen: (mod: Mod) => void }) {
  const format = useFormat();
  const { mod, estimate, actual } = props.row;
  return (
    <button
      type="button"
      onClick={() => props.onOpen(mod)}
      className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-accent"
    >
      <span className="min-w-0 flex-1">
        {props.car && <span className="block truncate text-xs text-muted-foreground">{props.car}</span>}
        <span className="block truncate text-sm font-medium">{mod.name}</span>
        <span className="block text-xs tabular-nums text-muted-foreground">
          {format.money(estimate)} → {format.money(actual)}
        </span>
      </span>
      <Change actual={actual} estimate={estimate} />
    </button>
  );
}

/** "+12%" above the plan (filled in), "-8%" below, "=" as planned. */
function Change(props: { actual: number; estimate: number }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { difference, ratio } = versusEstimate(props.actual, props.estimate);
  const text = difference === 0 ? "=" : format.change(ratio);
  const label =
    difference === 0
      ? t("expenses.estimates.asPlanned")
      : t(difference > 0 ? "expenses.estimates.above" : "expenses.estimates.below", { amount: format.money(Math.abs(difference)) });
  return (
    <span
      title={label}
      className={
        "shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums " +
        (difference > 0 ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground")
      }
    >
      <span aria-hidden>{text}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
