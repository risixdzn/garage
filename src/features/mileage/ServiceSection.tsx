import { useState } from "react";
import { CaretRight, Wrench } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { ShowAllToggle } from "@/components/ShowAllToggle";
import { Button } from "@/components/ui/button";
import type { Service } from "@/domain/mileage";
import { useFormat } from "@/i18n/use-format";
import { ServiceDue, ServiceStateLabel } from "./ServiceStatus";
import type { MileageSummary } from "./mileage-summary";

/** How many past services show before "show all". */
const LATEST_SERVICES = 3;

/**
 * The car's servicing: when the next one is due and how it stands, the
 * interval it is counted by, the buttons to log one and to change the
 * interval, and the past services, the latest few first.
 */
export function ServiceSection(props: {
  summary: MileageSummary & { services: Service[] };
  onLog: () => void;
  onInterval: () => void;
  onEdit: (service: Service) => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const { summary } = props;
  const { everyKm, everyMonths } = summary.interval;
  let every = "";
  if (everyKm && everyMonths) every = t("service.every", { distance: format.distance(everyKm), months: everyMonths });
  else if (everyKm) every = t("service.everyKm", { distance: format.distance(everyKm) });
  else if (everyMonths) every = t("service.everyMonths", { months: everyMonths });

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">{t("service.title")}</h2>
        {summary.outlook && <ServiceStateLabel state={summary.outlook.state} />}
      </div>
      <div className="space-y-3 rounded-lg border p-4">
        {summary.outlook ? (
          <div>
            <p className="mb-1 text-xs text-muted-foreground">{t("service.next")}</p>
            <ServiceDue outlook={summary.outlook} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t("service.none")}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {every}
          {summary.intervalIsDefault && <> · {t("service.isDefault")}</>}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={props.onLog}>
            <Wrench className="h-4 w-4" /> {t("service.log")}
          </Button>
          <Button size="sm" variant="outline" onClick={props.onInterval}>
            {t("service.interval")}
          </Button>
        </div>
        <ServiceHistory services={summary.services} onEdit={props.onEdit} />
      </div>
    </section>
  );
}

/** The services logged, newest first; past the latest few only when asked for. Nothing when there are none. */
function ServiceHistory(props: { services: readonly Service[]; onEdit: (service: Service) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [showAll, setShowAll] = useState(false);
  if (props.services.length === 0) return null;
  // newest first, in the same order lastServiceOf decides which one is the last
  const services = [...props.services].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
  const shown = showAll ? services : services.slice(0, LATEST_SERVICES);
  return (
    <div className="border-t pt-3">
      <p className="mb-1 text-xs text-muted-foreground">{t("service.historyTitle")}</p>
      <ul className="divide-y">
        {shown.map((service) => (
          <li key={service.id}>
            <button
              onClick={() => props.onEdit(service)}
              className="flex w-full items-center justify-between gap-3 py-2 text-left touch-manipulation"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium">{format.day(service.date)}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[service.km === undefined ? "" : format.distance(service.km), service.notes].filter(Boolean).join(" · ")}
                </span>
              </span>
              <CaretRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
      {services.length > LATEST_SERVICES && <ShowAllToggle all={showAll} count={services.length} onToggle={setShowAll} />}
    </div>
  );
}
