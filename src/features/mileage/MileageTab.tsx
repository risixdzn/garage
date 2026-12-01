import { useState } from "react";
import { Gauge } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Stat } from "@/components/Stat";
import { Button } from "@/components/ui/button";
import { useCarCosts } from "@/data/costs";
import type { Car } from "@/domain/car";
import { today } from "@/domain/dates";
import { isFillUp } from "@/domain/fuel";
import type { Reading, Service } from "@/domain/mileage";
import type { Mod } from "@/domain/mod";
import { useFormat } from "@/i18n/use-format";
import { EvolutionSection } from "./EvolutionSection";
import { FuelConsumption } from "./FuelConsumption";
import { IntervalForm } from "./IntervalForm";
import { MileageInsights } from "./MileageInsights";
import { ReadingForm } from "./ReadingForm";
import { ReadingList } from "./ReadingList";
import { ReadingReminder } from "./ReadingReminder";
import { ServiceForm } from "./ServiceForm";
import { ServiceSection } from "./ServiceSection";
import type { MileageSummary } from "./mileage-summary";

/** Which sheet is open, if any: a reading's or a service's (new when absent), or the service interval's. */
type OpenForm = { kind: "none" } | { kind: "reading"; reading?: Reading } | { kind: "service"; service?: Service } | { kind: "interval" };

/**
 * A car's mileage tab, the pressing things first: the reminder when a reading
 * is due, where the odometer and the pace stand, the next service, what the
 * car drinks once it has fill-ups, then how it all evolved, a few insights and
 * the readings themselves.
 */
export function MileageTab(props: { car: Car; summary: MileageSummary & { services: Service[] }; mods: Mod[] }) {
  const { t } = useTranslation();
  const { car, summary } = props;
  const [form, setForm] = useState<OpenForm>({ kind: "none" });
  const costs = useCarCosts(car.id);
  if (!costs) return null;
  const close = () => setForm({ kind: "none" });
  const logReading = () => setForm({ kind: "reading" });

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        {summary.reminder.due && <ReadingReminder reminder={summary.reminder} onLog={logReading} />}
        <MileageNumbers summary={summary} />
        {/* the reminder has this button already */}
        {!summary.reminder.due && (
          <Button className="w-full" onClick={logReading}>
            <Gauge className="h-4 w-4" /> {t("mileage.log")}
          </Button>
        )}
      </section>
      <ServiceSection
        summary={summary}
        onLog={() => setForm({ kind: "service" })}
        onInterval={() => setForm({ kind: "interval" })}
        onEdit={(service) => setForm({ kind: "service", service })}
      />
      {costs.some(isFillUp) && <FuelConsumption costs={costs} />}
      <EvolutionSection summary={summary} costs={costs} today={today()} />
      <MileageInsights summary={summary} />
      <ReadingList
        readings={summary.readings}
        mods={props.mods}
        onEdit={(reading) => {
          // a service's reading is changed with the service; install and fill-up readings are not editable here
          const service = summary.services.find((s) => s.id === reading.serviceId);
          setForm(service ? { kind: "service", service } : { kind: "reading", reading });
        }}
      />

      {form.kind === "reading" && <ReadingForm carId={car.id} reading={form.reading} readings={summary.readings} onClose={close} />}
      {form.kind === "service" && <ServiceForm carId={car.id} service={form.service} readings={summary.readings} onClose={close} />}
      {form.kind === "interval" && <IntervalForm carId={car.id} interval={summary.interval} onClose={close} />}
    </div>
  );
}

/** Where the odometer stands and how fast it moves; a dash for what the readings can't tell yet. */
function MileageNumbers({ summary }: { summary: MileageSummary }) {
  const { t } = useTranslation();
  const format = useFormat();
  const distance = (km: number | undefined) => (km === undefined ? "—" : format.distance(km));
  return (
    <dl className="grid grid-cols-2 gap-3">
      <Stat
        label={t("mileage.odometer")}
        value={distance(summary.current?.km)}
        hint={summary.current ? format.day(summary.current.date) : t("mileage.noReadings")}
      />
      <Stat
        label={t("mileage.perMonth")}
        value={distance(summary.perMonth)}
        hint={summary.perMonth === undefined ? t("mileage.needsSpan") : t("mileage.perMonthHint")}
      />
      <Stat label={t("mileage.thisMonth")} value={distance(summary.thisMonth)} />
      <Stat label={t("mileage.perYear")} value={distance(summary.perYear)} hint={t("mileage.perYearHint")} />
    </dl>
  );
}
