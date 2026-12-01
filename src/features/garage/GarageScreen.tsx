import { useMemo, useState, type ReactNode } from "react";
import { Garage, Plus } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { useCars } from "@/data/cars";
import { useAllCosts, useAllRecurring } from "@/data/costs";
import { useAllMileage } from "@/data/mileage";
import { useAllMods } from "@/data/mods";
import { useAllPhotos } from "@/data/photos";
import { useMonthlyBudget } from "@/data/settings";
import { addDays, today } from "@/domain/dates";
import { periodOf, summarizeExpenses, upcoming, type Spending } from "@/domain/expenses";
import { overviewTotals } from "@/domain/overview";
import { CarForm } from "@/features/cars/CarForm";
import { countOf } from "@/features/overview/OverviewTiles";
import { CarCard } from "./CarCard";
import { ModsSummary } from "./ModsSummary";
import { NeedsAttention } from "./NeedsAttention";
import { ThisMonth } from "./ThisMonth";
import { carsAtAGlance, type GarageContents } from "./cars-at-a-glance";

/** A recurring payment due within this many days is on the home's list. */
const PAYMENT_DUE_WITHIN_DAYS = 7;

/**
 * The home: the cars first, then what needs attention, the month's money and
 * the modifications' numbers, each short and leading to where the detail lives.
 */
export function GarageScreen() {
  const cars = useCars();
  const mods = useAllMods();
  const photos = useAllPhotos();
  const mileage = useAllMileage();
  const costs = useAllCosts();
  const recurring = useAllRecurring();
  const budget = useMonthlyBudget();
  if (!cars || !mods || !photos || !mileage || !costs || !recurring || budget === undefined) return <HomeScreen />;
  if (cars.length === 0) {
    return (
      <HomeScreen>
        <EmptyGarage />
      </HomeScreen>
    );
  }
  return (
    <HomeScreen>
      <Home cars={cars} mods={mods} photos={photos} {...mileage} costs={costs} recurring={recurring} budget={budget} />
    </HomeScreen>
  );
}

function HomeScreen(props: { children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <h1 className="mb-4 font-display text-2xl font-bold tracking-tight">{t("garage.title")}</h1>
      {props.children}
    </Screen>
  );
}

function EmptyGarage() {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Empty icon={<Garage className="h-6 w-6" />} title={t("garage.emptyTitle")} description={t("garage.emptyDescription")}>
        <Button onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" /> {t("garage.addFirstCar")}
        </Button>
      </Empty>
      {adding && <CarForm onClose={() => setAdding(false)} />}
    </>
  );
}

function Home(props: GarageContents & Pick<Spending, "costs" | "recurring"> & { budget: number | null }) {
  const { cars, mods, photos, readings, services, costs, recurring } = props;
  const day = today();
  const entries = useMemo(
    () => carsAtAGlance({ cars, mods, photos, readings, services }, day),
    [cars, mods, photos, readings, services, day],
  );
  const spent = useMemo(
    () => summarizeExpenses({ mods, costs, recurring }, periodOf("month", day), day).total,
    [mods, costs, recurring, day],
  );
  const totals = overviewTotals(entries.map((entry) => entry.signals.overview));
  return (
    <div className="space-y-6">
      <ul className="grid gap-3">
        {entries.map((entry) => (
          <li key={entry.car.id} className="min-w-0">
            <CarCard entry={entry} alone={entries.length === 1} />
          </li>
        ))}
      </ul>
      <NeedsAttention entries={entries} payments={upcoming({ costs, recurring }, day, addDays(day, PAYMENT_DUE_WITHIN_DAYS))} />
      <ThisMonth spent={spent} budget={props.budget} />
      {countOf(totals) > 0 && <ModsSummary totals={totals} />}
    </div>
  );
}
