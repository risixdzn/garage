import { useTranslation } from "react-i18next";
import { LineChart } from "@/components/charts/LineChart";
import type { Cost } from "@/domain/costs";
import { fuelLegs } from "@/domain/fuel";
import { dayFromNumber, dayNumber } from "@/domain/mileage";
import { consumptionTrend, type TrendRange } from "@/domain/mileage-trend";
import { useFormat } from "@/i18n/use-format";
import { ChartHint, MAX_DOTS } from "./chart-parts";
import { timeTicks } from "./time-ticks";

/** Consumption per measured stretch over the range, with its average; a line on what is missing until two stretches are measured. */
export function ConsumptionChart(props: { costs: readonly Cost[]; range: TrendRange; today: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { points, average } = consumptionTrend(props.costs, props.range, props.today);
  if (points.length < 2 || average === undefined) {
    // enough measured, just not in this stretch: say that rather than how to measure
    return (
      <ChartHint>
        {fuelLegs(props.costs).length < 2 ? t("mileage.evolution.consumptionNeeds") : t("mileage.evolution.consumptionFew")}
      </ChartHint>
    );
  }
  const first = points[0];
  const last = points[points.length - 1];
  const value = (y: number) => format.decimal(y) + " " + format.economyUnit;
  return (
    <div className="rounded-lg border p-3">
      <LineChart
        series={[
          {
            key: "consumption",
            points: points.map((p) => ({ x: dayNumber(p.day), y: format.economyNumber(p.kmPerLiter) })),
            style: "solid",
            dots: points.length <= MAX_DOTS,
          },
        ]}
        refLines={[{ y: format.economyNumber(average), label: t("mileage.evolution.average", { value: format.economy(average) }) }]}
        xTicks={timeTicks(first.day, last.day, format)}
        formatX={(x) => format.day(dayFromNumber(x))}
        formatY={value}
        ariaLabel={t("mileage.evolution.consumption")}
        caption={t("mileage.evolution.consumptionHint")}
      />
    </div>
  );
}
