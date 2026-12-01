import { useTranslation } from "react-i18next";
import { today } from "@/domain/dates";
import type { ServiceOutlook, ServiceState } from "@/domain/mileage";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";

/** "Due soon" and the like, as a small label: filled when it needs attention. Nothing when it can't be told. */
export function ServiceStateLabel(props: { state: ServiceState }) {
  const { t } = useTranslation();
  if (props.state === "unknown") return null;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-md border px-2 text-xs font-medium",
        props.state === "ok" ? "text-muted-foreground" : "border-primary bg-primary text-primary-foreground",
      )}
    >
      {t(`service.state.${props.state}`)}
    </span>
  );
}

/** When the next service is due, in a line or two: by distance, by date, and when at the current pace. */
export function ServiceDue(props: { outlook: ServiceOutlook }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { outlook } = props;
  if (outlook.state === "unknown") return <p className="text-sm text-muted-foreground">{t("service.unknown")}</p>;
  const parts: string[] = [];
  if (outlook.dueKm !== undefined) {
    const distance = format.distance(outlook.dueKm);
    parts.push(outlook.estimated ? t("service.dueAtEstimated", { distance }) : t("service.dueAt", { distance }));
  }
  if (outlook.dueDate) parts.push(t("service.dueBy", { date: format.day(outlook.dueDate) }));
  // the last reading is old and, at the usual pace, the car has passed the due distance since
  const probablyPast = outlook.expectedDate !== undefined && outlook.expectedDate <= today();
  if (probablyPast) {
    return (
      <div className="space-y-0.5 text-sm">
        {parts.length > 0 && <p className="font-medium">{parts.join(" · ")}</p>}
        <p className="text-muted-foreground">{t("service.probablyPast")}</p>
      </div>
    );
  }
  return (
    <div className="space-y-0.5 text-sm">
      {parts.length > 0 && <p className="font-medium">{parts.join(" · ")}</p>}
      {outlook.kmLeft !== undefined && <p className="text-muted-foreground">{kmLeftText(outlook.kmLeft)}</p>}
      {outlook.expectedDate && outlook.kmLeft !== undefined && outlook.kmLeft > 0 && (
        <p className="text-muted-foreground">{t("service.expected", { date: format.day(outlook.expectedDate) })}</p>
      )}
    </div>
  );

  function kmLeftText(kmLeft: number): string {
    if (Math.round(kmLeft) === 0) return t("service.dueNow");
    return kmLeft > 0
      ? t("service.left", { distance: format.distance(kmLeft) })
      : t("service.pastBy", { distance: format.distance(-kmLeft) });
  }
}
