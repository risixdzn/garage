import { useTranslation } from "react-i18next";
import { Stat } from "@/components/Stat";
import type { Cost } from "@/domain/costs";
import { fuelSummary } from "@/domain/fuel";
import { useFormat } from "@/i18n/use-format";

/**
 * A car's fuel consumption from its fill-ups (`costs` are that one car's): the
 * average, the latest stretch, what a kilometre (or mile) costs in fuel, and the average price at the pump.
 * A line on what is missing until two fill-ups have litres and an odometer.
 */
export function FuelConsumption(props: { costs: readonly Cost[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { average, last, lastVersusAverage, complete } = fuelSummary(props.costs);
  /** Further per litre is better, however the consumption is written. */
  function versusAverage(change: number): string {
    const percent = format.percent(Math.abs(change));
    if (Math.abs(change) < 0.005) return t("fuel.sameAsAverage");
    return change > 0 ? t("fuel.betterThanAverage", { percent }) : t("fuel.worseThanAverage", { percent });
  }

  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-semibold">{t("fuel.title")}</h2>
      {average && last ? (
        <dl className="grid grid-cols-2 gap-3">
          <Stat
            label={t("fuel.average")}
            value={format.economy(average.kmPerLiter)}
            hint={t("fuel.averageHint", { distance: format.distance(average.km), volume: format.volume(average.liters) })}
          />
          <Stat
            label={t("fuel.last")}
            value={format.economy(last.kmPerLiter)}
            hint={lastVersusAverage === undefined ? format.day(last.date) : versusAverage(lastVersusAverage)}
          />
          <Stat
            label={t("fuel.cost", { unit: format.distanceUnit })}
            value={format.moneyPerDistance(average.costPerKm)}
            hint={t("fuel.costHint")}
          />
          <Stat
            label={t("fuel.price")}
            value={format.moneyPerVolume(average.pricePerLiter)}
            hint={t(`fuel.pricePer.${format.volumeUnit}`)}
          />
        </dl>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          {complete >= 2 ? t("fuel.needsUnbroken") : t("fuel.needsTwo")}
        </p>
      )}
    </section>
  );
}
