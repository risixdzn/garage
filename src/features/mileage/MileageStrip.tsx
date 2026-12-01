import { CaretRight, Gauge, Plus } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { paths } from "@/app/router";
import { Sparkline } from "@/components/charts/Sparkline";
import { Button } from "@/components/ui/button";
import { today } from "@/domain/dates";
import { dayNumber } from "@/domain/mileage";
import { odometerTrend } from "@/domain/mileage-trend";
import { useFormat } from "@/i18n/use-format";
import type { MileageSummary } from "./mileage-summary";
import { ServiceStateLabel } from "./ServiceStatus";

/**
 * The Summary tab's glance at mileage and service: odometer, pace and where the
 * next service stands, and a small line of the odometer's last months and the
 * ones ahead, leading to the Km tab. A small button logs a reading.
 */
export function MileageStrip(props: { carId: number; summary: MileageSummary; onLog: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { summary } = props;
  const outlook = summary.outlook;
  // the last six months and the three ahead, at a glance
  const trend = odometerTrend(summary.readings, "6m", today(), { pace: summary.perMonth });
  const point = (p: { day: string; km: number }) => ({ x: dayNumber(p.day), y: p.km });
  let serviceText = t("service.noneShort");
  if (outlook?.kmLeft !== undefined) {
    serviceText =
      outlook.kmLeft >= 0
        ? t("service.left", { distance: format.distance(outlook.kmLeft) })
        : t("service.pastBy", { distance: format.distance(-outlook.kmLeft) });
  } else if (outlook?.dueDate) serviceText = t("service.dueBy", { date: format.day(outlook.dueDate) });
  else if (outlook) serviceText = t("service.unknown");

  return (
    <section>
      <div className="rounded-lg border">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
          <a
            href={paths.mileage(props.carId)}
            className="flex min-w-0 items-center gap-2 text-sm font-medium focus-visible:outline-none focus-visible:underline"
          >
            <Gauge className="h-4 w-4 shrink-0" />
            <span className="truncate">{t("mileage.title")}</span>
            <CaretRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </a>
          <Button variant="ghost" size="sm" className="-mr-2 shrink-0" onClick={props.onLog} aria-label={t("mileage.log")}>
            <Plus className="h-4 w-4" /> {t("mileage.logShort")}
          </Button>
        </div>
        <dl className="grid grid-cols-3 divide-x">
          <Cell label={t("mileage.odometer")} value={summary.current ? format.distance(summary.current.km) : "—"} />
          <Cell label={t("mileage.perMonth")} value={summary.perMonth === undefined ? "—" : format.distance(summary.perMonth)} />
          <Cell
            label={t("service.title")}
            value={outlook && outlook.state !== "unknown" ? <ServiceStateLabel state={outlook.state} /> : "—"}
            hint={serviceText}
          />
        </dl>
        {trend && trend.history.length > 1 && (
          <a
            href={paths.mileage(props.carId)}
            className="flex items-center gap-3 border-t px-4 py-2 text-xs text-muted-foreground focus-visible:outline-none focus-visible:underline"
          >
            <span className="shrink-0">{t("mileage.evolution.title")}</span>
            <span className="min-w-0 flex-1 text-foreground">
              <Sparkline
                height={28}
                series={[
                  { key: "history", points: trend.history.map(point), style: "solid" },
                  { key: "projection", points: trend.projection.map(point), style: "dashed" },
                ]}
              />
            </span>
            <CaretRight className="h-4 w-4 shrink-0" />
          </a>
        )}
      </div>
    </section>
  );
}

function Cell(props: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="min-w-0 px-2 py-3 min-[375px]:px-3">
      <dt className="text-xs text-muted-foreground">{props.label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium tabular-nums">{props.value}</dd>
      {props.hint && <dd className="break-words text-xs text-muted-foreground">{props.hint}</dd>}
    </div>
  );
}
