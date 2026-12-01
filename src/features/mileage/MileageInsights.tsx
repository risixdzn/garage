import { useTranslation } from "react-i18next";
import { useFormat } from "@/i18n/use-format";
import type { MileageSummary } from "./mileage-summary";

/** What the readings add up to: the busiest month, the distance since the last service, and all that was tracked. Nothing until one of them is known. */
export function MileageInsights({ summary }: { summary: MileageSummary }) {
  const { t } = useTranslation();
  const format = useFormat();
  const rows: { label: string; value: string; hint?: string }[] = [];
  if (summary.busiest?.km) {
    rows.push({
      label: t("mileage.busiestMonth"),
      value: format.distance(summary.busiest.km),
      hint: format.month(summary.busiest.month, { month: "long", year: "numeric" }),
    });
  }
  if (summary.sinceService !== undefined) {
    const hint = summary.sinceServiceEstimated ? t("mileage.estimated") : undefined;
    rows.push({ label: t("mileage.sinceService"), value: format.distance(summary.sinceService), hint });
  }
  if (summary.tracked) {
    rows.push({
      label: t("mileage.tracked"),
      value: format.distance(summary.tracked.km),
      hint: t("mileage.daysTracked", { count: summary.tracked.days }),
    });
  }
  if (rows.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-semibold">{t("mileage.insightsTitle")}</h2>
      <dl className="divide-y rounded-lg border">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-3 px-4 py-3">
            <dt className="text-sm text-muted-foreground">{row.label}</dt>
            <dd className="text-right">
              <span className="block whitespace-nowrap text-sm font-medium tabular-nums">{row.value}</span>
              {row.hint && <span className="block text-xs text-muted-foreground">{row.hint}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
