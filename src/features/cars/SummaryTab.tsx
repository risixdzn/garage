import { CaretRight, Wallet } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { paths } from "@/app/router";
import { Button } from "@/components/ui/button";
import type { Car } from "@/domain/car";
import type { Mod } from "@/domain/mod";
import type { CarSignals } from "@/domain/overview";
import { MileageStrip } from "@/features/mileage/MileageStrip";
import type { MileageSummary } from "@/features/mileage/mileage-summary";
import { CarSuggestions } from "@/features/overview/CarSuggestions";
import { CategoryBars } from "@/features/overview/CategoryBars";
import { OverviewTiles, countOf } from "@/features/overview/OverviewTiles";
import { CarSpecs } from "./CarSpecs";

/**
 * A car at a glance, the pressing things first: where the mileage and the
 * next service stand, what its numbers suggest doing, what the modifications
 * add up to and where the money goes, and last the car's own facts. Each block
 * leads to the tab or screen that has the detail.
 */
export function SummaryTab(props: {
  car: Car;
  signals: CarSignals;
  mileage?: MileageSummary;
  onOpenMod: (mod: Mod) => void;
  onLog: () => void;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const { car, signals } = props;
  const { overview } = signals;
  return (
    <div className="space-y-6">
      {props.mileage && <MileageStrip carId={car.id} summary={props.mileage} onLog={props.onLog} />}
      <CarSuggestions carId={car.id} signals={signals} onOpen={props.onOpenMod} onLog={props.onLog} />
      {countOf(overview) > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold">{t("car.modsHeading")}</h2>
            <Button variant="ghost" size="sm" className="-mr-2 shrink-0" asChild>
              <a href={paths.carMods(car.id)}>
                {t("car.summary.seeMods")} <CaretRight className="h-4 w-4" />
              </a>
            </Button>
          </div>
          <OverviewTiles totals={overview} />
        </section>
      )}
      {overview.byCategory.length > 1 && <CategoryBars categories={overview.byCategory} />}
      <Button variant="outline" className="w-full" asChild>
        <a href={paths.expenses(car.id)}>
          <Wallet className="h-4 w-4" /> {t("car.summary.seeExpenses")}
        </a>
      </Button>
      <section className="space-y-2">
        <h2 className="font-display text-lg font-semibold">{t("car.summary.facts")}</h2>
        <CarSpecs car={car} onEdit={props.onEdit} />
        {car.notes && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{car.notes}</p>}
      </section>
    </div>
  );
}
