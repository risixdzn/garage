import { useState } from "react";
import { Gauge, Wrench, type Icon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { paths } from "@/app/router";
import { ShowAllToggle } from "@/components/ShowAllToggle";
import { TipList, type Tip } from "@/components/TipList";
import { carTitle } from "@/domain/car";
import type { DuePayment } from "@/domain/costs";
import { garageAttention, type Suggestion } from "@/domain/overview";
import { COST_TYPE_ICONS } from "@/features/costs/cost-types";
import { useSuggestionText } from "@/features/overview/suggestion-text";
import { useFormat } from "@/i18n/use-format";
import type { CarAtAGlance } from "./cars-at-a-glance";

/** The suggestions about the odometer and the service lead to the car's mileage; the others are about its modifications. */
const ABOUT_MILEAGE: Partial<Record<Suggestion["kind"], Icon>> = {
  service: Wrench,
  firstService: Wrench,
  reading: Gauge,
  firstReading: Gauge,
};

/** How many show before "show all": the home stays short, and the most pressing come first. */
const FIRST_ITEMS = 4;

/**
 * What wants doing first across the garage, whichever car it is on: what each
 * car's numbers suggest and the recurring `payments` about to be due, each
 * leading to where it is dealt with.
 */
export function NeedsAttention(props: { entries: CarAtAGlance[]; payments: DuePayment[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const text = useSuggestionText();
  const [all, setAll] = useState(false);
  const severalCars = props.entries.length > 1;
  const nameOf = (carId: number) => {
    const entry = severalCars ? props.entries.find(({ car }) => car.id === carId) : undefined;
    return entry && carTitle(entry.car);
  };
  const items = garageAttention(props.entries, props.payments).map((item): Tip => {
    if (item.kind === "payment") {
      const { recurring, due } = item.payment;
      return {
        key: `payment:${recurring.id}:${due}`,
        lead: nameOf(recurring.carId),
        text: t("garage.attention.payment", {
          type: t(`costType.${recurring.type}`),
          date: format.day(due),
          amount: format.money(recurring.amount),
        }),
        icon: COST_TYPE_ICONS[recurring.type],
        href: paths.expenses(undefined, "recurring"),
      };
    }
    const { car } = item.entry;
    const mileageIcon = ABOUT_MILEAGE[item.suggestion.kind];
    return {
      key: `${car.id}:${item.suggestion.kind}`,
      lead: nameOf(car.id),
      text: text(item.suggestion),
      icon: mileageIcon,
      href: mileageIcon ? paths.mileage(car.id) : paths.carMods(car.id),
    };
  });
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-semibold">{t("garage.attention.title")}</h2>
      {items.length > 0 ? (
        <TipList items={all ? items : items.slice(0, FIRST_ITEMS)} />
      ) : (
        <p className="text-sm text-muted-foreground">{t("garage.attention.none")}</p>
      )}
      {items.length > FIRST_ITEMS && <ShowAllToggle all={all} count={items.length} onToggle={setAll} />}
    </section>
  );
}
