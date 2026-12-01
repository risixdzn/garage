import { useTranslation } from "react-i18next";
import { samePeriod, type Period, type PeriodAmount } from "@/domain/expenses";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { usePeriodName } from "./use-period-name";

const CHART_HEIGHT = 120;

/**
 * The money per month (or per year) as bars, the chosen period filled in;
 * tapping a bar chooses its period. A dashed line marks the budget per bar, when there is one;
 * an outline on top of a bar is what recurring costs will still take in it.
 */
export function SpendingChart(props: { bars: PeriodAmount[]; selected: Period; budget?: number; onPick: (period: Period) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const periodName = usePeriodName();
  const max = Math.max(0, ...props.bars.map((bar) => bar.amount + bar.ahead), props.budget === undefined ? 0 : props.budget);
  const anyAhead = props.bars.some((bar) => bar.ahead > 0);
  const height = (amount: number) => (max > 0 ? (Math.max(0, amount) / max) * CHART_HEIGHT : 0);
  const short = (period: Period) => (period.kind === "month" ? format.month(period.month, { month: "short" }) : periodName(period));
  return (
    <figure>
      <div className="relative" style={{ height: CHART_HEIGHT }}>
        {props.budget !== undefined && max > 0 && (
          <div
            aria-hidden
            className="absolute inset-x-0 border-t border-dashed border-foreground/60"
            style={{ bottom: height(props.budget) }}
          />
        )}
        <ol className="relative flex h-full items-end gap-1">
          {props.bars.map((bar) => {
            const values = { period: periodName(bar.period), amount: format.money(bar.amount), ahead: format.money(bar.ahead) };
            const label = bar.ahead > 0 ? t("expenses.chart.barLabelAhead", values) : t("expenses.chart.barLabel", values);
            const on = samePeriod(bar.period, props.selected);
            return (
              <li key={periodName(bar.period)} className="flex h-full min-w-0 flex-1">
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={on}
                  title={label}
                  onClick={() => props.onPick(bar.period)}
                  className="flex h-full w-full flex-col justify-end touch-manipulation"
                >
                  {bar.ahead > 0 && (
                    // still to be paid: an outline on top of what went already
                    <span
                      className="block w-full rounded-t-sm border border-b-0 border-dashed border-foreground/60"
                      style={{ height: height(bar.ahead) }}
                    />
                  )}
                  <span
                    className={cn(
                      "block w-full",
                      bar.ahead > 0 ? "" : "rounded-t-sm",
                      on ? "bg-primary" : bar.amount > 0 ? "bg-primary/25" : "bg-border",
                    )}
                    style={{ height: Math.max(2, height(bar.amount)) }}
                  />
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <ol className="mt-1 flex gap-1" aria-hidden>
        {props.bars.map((bar) => (
          <li
            key={periodName(bar.period)}
            className={cn(
              "min-w-0 flex-1 truncate text-center text-[10px] text-muted-foreground",
              samePeriod(bar.period, props.selected) && "font-semibold text-foreground",
            )}
          >
            {bar.period.kind === "month" ? (
              <>
                {/* one letter on the narrowest phones, where three don't fit */}
                <span className="min-[375px]:hidden">{format.month(bar.period.month, { month: "narrow" })}</span>
                <span className="hidden min-[375px]:inline">{short(bar.period)}</span>
              </>
            ) : (
              short(bar.period)
            )}
          </li>
        ))}
      </ol>
      {(props.budget !== undefined || anyAhead) && (
        <figcaption className="mt-2 text-xs text-muted-foreground">
          {[props.budget !== undefined ? t("expenses.chart.budgetLine") : "", anyAhead ? t("expenses.chart.aheadHint") : ""]
            .filter(Boolean)
            .join(" ")}
        </figcaption>
      )}
    </figure>
  );
}
