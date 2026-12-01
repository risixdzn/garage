import { useMemo, useState } from "react";
import { Plus, Wallet } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { paths, switchTo, type ExpensesTab } from "@/app/router";
import { Screen, ScreenHeader } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { PillSelect } from "@/components/ui/pill-select";
import { useCars } from "@/data/cars";
import { useAllCosts, useAllRecurring } from "@/data/costs";
import { useAllMods } from "@/data/mods";
import { useMonthlyBudget } from "@/data/settings";
import { carTitle, type Car } from "@/domain/car";
import type { Cost, DuePayment, Recurring } from "@/domain/costs";
import { today } from "@/domain/dates";
import { periodOf, summarizeExpenses, type ExpenseRecord, type Period } from "@/domain/expenses";
import { modTotal, type Mod } from "@/domain/mod";
import { CostForm } from "@/features/costs/CostForm";
import { DueSheet } from "@/features/costs/DueSheet";
import { EditModSheet } from "@/features/mods/EditModSheet";
import { BudgetForm } from "./BudgetForm";
import { EstimatesTab } from "./EstimatesTab";
import { ExpensesTabs } from "./ExpensesTabs";
import { OverviewTab } from "./OverviewTab";
import { RecordsTab } from "./RecordsTab";
import { RecurringTab } from "./RecurringTab";

/** Which sheet is open, if any. */
type OpenForm =
  | { kind: "none" }
  | { kind: "mod"; mod: Mod }
  | { kind: "budget" }
  | { kind: "newCost" }
  | { kind: "newRecurring" }
  | { kind: "cost"; cost: Cost }
  | { kind: "recurring"; recurring: Recurring }
  | { kind: "payment"; recurring: Recurring; due: string; stored?: Cost };

/**
 * The money that goes into every car, or into one (`carId`): modifications and
 * running costs, a sub-tab at a time. The overview and the records cover a
 * month, a year or all of it; the period and the car stay as they are from one
 * sub-tab to the next.
 */
export function ExpensesScreen(props: { carId?: number; tab: ExpensesTab }) {
  const cars = useCars();
  const mods = useAllMods();
  const costs = useAllCosts();
  const recurring = useAllRecurring();
  const budget = useMonthlyBudget();
  if (cars === undefined || mods === undefined || costs === undefined || recurring === undefined || budget === undefined) {
    return <main className="min-h-dvh" />;
  }
  const car = cars.find((each) => each.id === props.carId);
  const ofCar = <T extends { carId: number }>(list: T[]) => (car ? list.filter((each) => each.carId === car.id) : list);
  return (
    <ExpensesContent
      tab={props.tab}
      cars={cars}
      car={car}
      mods={ofCar(mods)}
      costs={ofCar(costs)}
      recurring={ofCar(recurring)}
      budget={budget}
    />
  );
}

function ExpensesContent(props: {
  tab: ExpensesTab;
  cars: Car[];
  car?: Car;
  mods: Mod[];
  costs: Cost[];
  recurring: Recurring[];
  budget: number | null;
}) {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<Period>(() => periodOf("month", today()));
  const [form, setForm] = useState<OpenForm>({ kind: "none" });
  const { tab, mods, costs, recurring } = props;
  const day = today();
  // the budget is the whole garage's: it says nothing about one car of several
  const budgetApplies = !props.car || props.cars.length === 1;
  const monthlyBudget = budgetApplies && props.budget !== null ? props.budget : undefined;
  const summary = useMemo(
    () => summarizeExpenses({ mods, costs, recurring }, period, day, monthlyBudget),
    [mods, costs, recurring, period, day, monthlyBudget],
  );
  const carNames = props.car || props.cars.length < 2 ? undefined : new Map(props.cars.map((each) => [each.id, carTitle(each)]));
  const close = () => setForm({ kind: "none" });
  const openMod = (mod: Mod) => setForm({ kind: "mod", mod });
  const openPayment = (payment: DuePayment) => setForm({ kind: "payment", ...payment });
  const openRecurring = (schedule: Recurring) => setForm({ kind: "recurring", recurring: schedule });
  const openRecord = (record: ExpenseRecord) => {
    const { source } = record;
    if (source.kind === "mod") openMod(source.mod);
    else if (source.kind === "due") openPayment(source.payment);
    else {
      const { cost } = source;
      const schedule = recurring.find((each) => each.id === cost.recurringId);
      // a payment of a recurring cost still there opens as that payment; any other as a cost of its own
      if (schedule && cost.due) setForm({ kind: "payment", recurring: schedule, due: cost.due, stored: cost });
      else setForm({ kind: "cost", cost });
    }
  };
  const firstCar = props.car || props.cars[0];
  const nothingYet = mods.every((mod) => modTotal(mod) === 0) && costs.length === 0 && recurring.length === 0;

  return (
    <Screen>
      <ScreenHeader title={t("expenses.title")} />
      {props.cars.length > 1 && <CarFilter cars={props.cars} car={props.car} tab={tab} />}
      {nothingYet ? (
        <Empty icon={<Wallet className="h-6 w-6" />} title={t("expenses.empty.title")} description={t("expenses.empty.description")}>
          {firstCar && (
            <Button onClick={() => setForm({ kind: "newCost" })}>
              <Plus className="h-4 w-4" /> {t("expenses.addCost")}
            </Button>
          )}
        </Empty>
      ) : (
        <div className="space-y-6">
          <ExpensesTabs carId={props.car?.id} tab={tab} />
          {tab === "overview" && (
            <OverviewTab
              summary={summary}
              period={period}
              today={day}
              budget={budgetApplies ? { monthly: monthlyBudget, onEdit: () => setForm({ kind: "budget" }) } : undefined}
              onPeriod={setPeriod}
            />
          )}
          {tab === "records" && (
            <RecordsTab
              summary={summary}
              period={period}
              today={day}
              carNames={carNames}
              onPeriod={setPeriod}
              onOpen={openRecord}
              onAdd={() => setForm({ kind: "newCost" })}
            />
          )}
          {tab === "recurring" && (
            <RecurringTab
              upcoming={summary.upcoming}
              recurring={recurring}
              costs={costs}
              today={day}
              carNames={carNames}
              onOpenPayment={openPayment}
              onOpenRecurring={openRecurring}
              onAdd={() => setForm({ kind: "newRecurring" })}
            />
          )}
          {tab === "estimates" && <EstimatesTab summary={summary} carNames={carNames} onOpen={openMod} />}
        </div>
      )}
      {form.kind === "mod" && <EditModSheet mod={form.mod} onClose={close} />}
      {form.kind === "budget" && <BudgetForm budget={monthlyBudget} onClose={close} />}
      {form.kind === "newCost" && firstCar && <CostForm cars={props.cars} carId={firstCar.id} onClose={close} />}
      {form.kind === "newRecurring" && firstCar && (
        <CostForm cars={props.cars} carId={firstCar.id} type="insurance" repeat="recurring" onClose={close} />
      )}
      {form.kind === "cost" && <CostForm cars={props.cars} carId={form.cost.carId} cost={form.cost} onClose={close} />}
      {form.kind === "recurring" && <CostForm cars={props.cars} carId={form.recurring.carId} recurring={form.recurring} onClose={close} />}
      {form.kind === "payment" && (
        <DueSheet
          recurring={form.recurring}
          due={form.due}
          stored={form.stored}
          onEditRecurring={() => openRecurring(form.recurring)}
          onClose={close}
        />
      )}
    </Screen>
  );
}

/** Every car, or one: a pill that opens the phone's picker. The sub-tab stays as it is, and so does the phone's back. */
function CarFilter(props: { cars: Car[]; car?: Car; tab: ExpensesTab }) {
  const { t } = useTranslation();
  const everyCar = t("expenses.allCars");
  return (
    <div className="-mt-3 mb-5">
      <PillSelect
        label={t("expenses.carFilter")}
        value={props.car ? String(props.car.id) : ""}
        options={[{ value: "", label: everyCar }, ...props.cars.map((car) => ({ value: String(car.id), label: carTitle(car) }))]}
        onChange={(id) => switchTo(paths.expenses(id ? Number(id) : undefined, props.tab))}
        active={props.car !== undefined}
        className="max-w-full"
      >
        {props.car ? carTitle(props.car) : everyCar}
      </PillSelect>
    </div>
  );
}
