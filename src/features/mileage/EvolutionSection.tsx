import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Segmented } from "@/components/ui/segmented";
import type { Cost } from "@/domain/costs";
import { toKm } from "@/domain/distance";
import { isFillUp } from "@/domain/fuel";
import { TREND_RANGES, monthlyTrend, odometerTrend, type TrendRange } from "@/domain/mileage-trend";
import { useFormat } from "@/i18n/use-format";
import { ChartHint } from "./chart-parts";
import { ConsumptionChart } from "./ConsumptionChart";
import type { MileageSummary } from "./mileage-summary";
import { MonthlyChart } from "./MonthlyChart";
import { OdometerChart } from "./OdometerChart";

const RANGE_LABELS = {
  "6m": "mileage.evolution.ranges.6m",
  "1y": "mileage.evolution.ranges.1y",
  all: "mileage.evolution.ranges.all",
} as const satisfies Record<TrendRange, string>;

/** The charts, one shown at a time. */
const VIEWS = ["odometer", "monthly", "consumption"] as const;
type View = (typeof VIEWS)[number];

/** Milestones fall on multiples of this, in the unit shown. */
const ROUND_DISTANCE = 10_000;

/**
 * The car's mileage over a chosen stretch, one chart at a time: the odometer
 * carried on ahead at its average pace with the milestones on the way, the
 * distance of each month, or fuel consumption over time (`costs` are the
 * car's). Nothing for a car with no readings and no fill-ups.
 */
export function EvolutionSection(props: { summary: MileageSummary; costs: readonly Cost[]; today: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [view, setView] = useState<View>("odometer");
  const [range, setRange] = useState<TrendRange>("1y");
  const { summary, today } = props;
  // round numbers of the unit shown: 10.000 km, or 10.000 miles
  const roundKm = toKm(ROUND_DISTANCE, format.distanceUnit);
  const trend = odometerTrend(summary.readings, range, today, {
    pace: summary.perMonth,
    serviceDue: summary.outlook && { km: summary.outlook.dueKm, date: summary.outlook.dueDate },
    roundKm,
  });
  if (!trend && !props.costs.some(isFillUp)) return null;
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-semibold">{t("mileage.evolution.title")}</h2>
      <Segmented
        label={t("mileage.evolution.view")}
        value={view}
        options={VIEWS.map((each) => ({ value: each, label: t(`mileage.evolution.views.${each}`) }))}
        onChange={setView}
      />
      <Segmented
        label={t("mileage.evolution.range")}
        value={range}
        options={TREND_RANGES.map((each) => ({ value: each, label: t(RANGE_LABELS[each]) }))}
        onChange={setRange}
      />
      {view === "odometer" &&
        (trend ? (
          <OdometerChart trend={trend} pace={summary.perMonth} costs={props.costs} />
        ) : (
          <ChartHint>{t("mileage.chartEmpty")}</ChartHint>
        ))}
      {view === "monthly" && (
        <MonthlyChart months={monthlyTrend(summary.readings, range, today, summary.perMonth)} pace={summary.perMonth} />
      )}
      {view === "consumption" && <ConsumptionChart costs={props.costs} range={range} today={today} />}
    </section>
  );
}
