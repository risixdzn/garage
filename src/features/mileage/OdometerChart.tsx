import { useTranslation } from "react-i18next";
import { LineChart } from "@/components/charts/LineChart";
import type { Cost } from "@/domain/costs";
import { fromKm, toKm } from "@/domain/distance";
import { fuelSummary } from "@/domain/fuel";
import { dayFromNumber, dayNumber } from "@/domain/mileage";
import { aheadAtPace, type Milestone, type OdometerTrend } from "@/domain/mileage-trend";
import { fromLiters, toLiters } from "@/domain/volume";
import { useFormat } from "@/i18n/use-format";
import { ChartHint, MAX_DOTS } from "./chart-parts";
import { timeTicks } from "./time-ticks";

/**
 * The odometer over the stretch, carried on ahead at the average `pace` with
 * the milestones on the way, and under it what that comes to: the odometer at
 * the end, each milestone, and the year ahead in distance and fuel (`costs`
 * are the car's).
 */
export function OdometerChart(props: { trend: OdometerTrend; pace?: number; costs: readonly Cost[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { trend, pace } = props;
  const unit = format.distanceUnit;
  // drawn in the unit shown, so the axis falls on round numbers of it
  const point = (p: { day: string; km: number }) => ({ x: dayNumber(p.day), y: fromKm(p.km, unit) });
  /** A projected distance to the hundred of the unit shown: the projection is a rough guide, not a reading. */
  const rough = (km: number) => toKm(Math.round(fromKm(km, unit) / 100) * 100, unit);
  const end = trend.projection[trend.projection.length - 1];
  const consumption = fuelSummary(props.costs).average;
  const year = pace === undefined ? undefined : aheadAtPace(pace, 12, consumption);
  return (
    <div className="space-y-2">
      {trend.history.length < 2 && trend.projection.length === 0 ? (
        <ChartHint>{t("mileage.evolution.needsPace")}</ChartHint>
      ) : (
        <div className="rounded-lg border p-3">
          <LineChart
            series={[
              // dots mark the readings while there are few enough to tell apart
              { key: "history", points: trend.history.map(point), style: "solid", dots: trend.history.length <= MAX_DOTS },
              { key: "projection", points: trend.projection.map(point), style: "dashed", label: t("mileage.evolution.projection") },
            ]}
            markers={trend.milestones.map((milestone) => ({ ...point(milestone), label: markerLabel(milestone) }))}
            xTicks={timeTicks(trend.from, trend.projection.length > 0 ? trend.to : trend.lastReading, format)}
            formatX={(x) => format.day(dayFromNumber(x))}
            formatY={(y) => format.distance(toKm(y, unit))}
            ariaLabel={t("mileage.evolution.odometer")}
            caption={
              pace === undefined
                ? t("mileage.evolution.needsPace")
                : trend.history.length === 0
                  ? t("mileage.evolution.odometerHintOld", { pace: format.distance(pace), date: format.day(trend.lastReading) })
                  : t("mileage.evolution.odometerHint", { pace: format.distance(pace) })
            }
          />
        </div>
      )}
      {pace !== undefined && (
        <ul className="space-y-1 text-sm">
          {end && (
            <li>
              {t("mileage.evolution.ahead", {
                months: trend.aheadMonths,
                distance: format.distance(rough(end.km)),
                date: format.month(end.day.slice(0, 7), { month: "long", year: "numeric" }),
              })}
            </li>
          )}
          {trend.milestones.map((milestone) => (
            <li key={milestone.kind + milestone.km}>{milestoneText(milestone)}</li>
          ))}
          {year && (
            <li className="text-muted-foreground">
              {year.liters !== undefined && year.fuelCost !== undefined
                ? t("mileage.evolution.yearFuel", {
                    distance: format.distance(rough(year.km)),
                    volume: format.volume(toLiters(Math.round(fromLiters(year.liters, format.volumeUnit)), format.volumeUnit)),
                    money: format.roughMoney(year.fuelCost),
                  })
                : t("mileage.evolution.year", { distance: format.distance(rough(year.km)) })}
            </li>
          )}
        </ul>
      )}
    </div>
  );

  function milestoneText(milestone: Milestone): string {
    if (milestone.kind === "service" && milestone.byDate) return t("mileage.evolution.serviceByDate", { date: format.day(milestone.day) });
    const values = {
      distance: format.distance(milestone.km),
      date: format.month(milestone.day.slice(0, 7), { month: "long", year: "numeric" }),
    };
    return milestone.kind === "service" ? t("mileage.evolution.service", values) : t("mileage.evolution.round", values);
  }

  /** Rings close together would have their labels overlap: the service says what it is, a round number only when alone (the list below names them all). */
  function markerLabel(milestone: Milestone): string {
    if (milestone.kind === "service") return t("service.title");
    return trend.milestones.length === 1 ? format.distance(milestone.km) : "";
  }
}
