import { useTranslation } from "react-i18next";
import type { MonthBar } from "@/domain/mileage-trend";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { ChartHint } from "./chart-parts";

const CHART_HEIGHT = 120;
/** With more bars than this, they stand closer together. */
const DENSE_BARS = 24;
/** Up to this many bars each has its month's name; up to twice as many, every third month does; past that only the years are named. */
const LABELLED_BARS = 12;

/**
 * One bar per month: driven (lighter where the readings only partly cover the
 * month), then the months ahead outlined at the average pace, which a dotted line
 * also marks across. Each bar says its value to screen readers.
 */
export function MonthlyChart(props: { months: MonthBar[]; pace?: number }) {
  const { t } = useTranslation();
  const format = useFormat();
  const max = Math.max(0, ...props.months.map((month) => month.km ?? 0), props.pace === undefined ? 0 : props.pace);
  // counted from January, which always has a label (its year, once there are more bars than one year's)
  const bars = props.months.length;
  const every = bars <= LABELLED_BARS ? 1 : bars <= 2 * LABELLED_BARS ? 3 : 12;
  const height = (km: number) => (km / max) * CHART_HEIGHT;
  // over more than a year of bars, January says which year it starts
  const yearStart = (month: string) => (props.months.length > LABELLED_BARS && month.endsWith("-01") ? month.slice(0, 4) : "");

  if (max === 0) return <ChartHint>{t("mileage.chartEmpty")}</ChartHint>;
  return (
    <figure className="rounded-lg border p-4">
      <p className="mb-2 text-xs tabular-nums text-muted-foreground">{format.distance(max)}</p>
      <div className="relative" style={{ height: CHART_HEIGHT }}>
        {props.pace !== undefined && (
          <div
            aria-hidden
            className="absolute inset-x-0 border-t border-dotted border-foreground/50"
            style={{ bottom: height(props.pace) }}
          />
        )}
        <ol className={cn("relative flex h-full items-end", props.months.length > DENSE_BARS ? "gap-px" : "gap-1")}>
          {props.months.map((month) => {
            const km = month.km ?? 0;
            const values = {
              month: format.month(month.month, { month: "long", year: "numeric" }),
              distance: month.km === undefined ? "—" : format.distance(km),
            };
            const label = month.projected ? t("mileage.chartLabelAhead", values) : t("mileage.chartLabel", values);
            return (
              <li key={month.month} className="flex h-full min-w-0 flex-1 flex-col justify-end" aria-label={label} title={label}>
                <span
                  className={cn(
                    "block w-full rounded-t-sm",
                    month.projected
                      ? "border border-b-0 border-dashed border-foreground/60"
                      : month.partial
                        ? "bg-primary/30"
                        : "bg-primary",
                    !month.projected && km === 0 && "bg-border",
                  )}
                  style={{ height: Math.max(2, height(km)) }}
                />
              </li>
            );
          })}
        </ol>
      </div>
      <ol className={cn("mt-1 flex", props.months.length > DENSE_BARS ? "gap-px" : "gap-1")} aria-hidden>
        {props.months.map((month) => (
          <li key={month.month} className="min-w-0 flex-1 text-center text-[10px] text-muted-foreground">
            {(Number(month.month.slice(5, 7)) - 1) % every === 0 && (
              <>
                {/* one letter on the narrowest phones, where three don't fit */}
                <span className="min-[375px]:hidden">{yearStart(month.month) || format.month(month.month, { month: "narrow" })}</span>
                <span className="hidden min-[375px]:inline">{yearStart(month.month) || format.month(month.month, { month: "short" })}</span>
              </>
            )}
          </li>
        ))}
      </ol>
      <figcaption className="mt-3 text-xs text-muted-foreground">
        {props.pace === undefined ? t("mileage.chartHintPast") : t("mileage.chartHint")}
      </figcaption>
    </figure>
  );
}
