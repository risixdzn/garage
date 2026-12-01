import { useCarReadings } from "@/data/mileage";
import { useCarMods } from "@/data/mods";
import { carTitle, type Car } from "@/domain/car";
import { CarForm } from "@/features/cars/CarForm";
import { CostForm } from "@/features/costs/CostForm";
import { ReadingForm } from "@/features/mileage/ReadingForm";
import { ModForm } from "@/features/mods/ModForm";

/** What the quick-add menu can start: a fill-up, a mileage reading, a modification, any other cost, or a new car. */
export type QuickAddKind = "fillUp" | "reading" | "mod" | "cost" | "car";

/** The form of the thing picked in the quick-add menu, for `car` (a new car needs none). */
export function QuickAddForm(props: { kind: QuickAddKind; car?: Car; cars: Car[]; onClose: () => void }) {
  const { kind, car } = props;
  if (kind === "car") return <CarForm onClose={props.onClose} />;
  if (!car) return null;
  if (kind === "reading") return <NewReading car={car} onClose={props.onClose} />;
  if (kind === "mod") return <NewMod car={car} onClose={props.onClose} />;
  return <CostForm cars={props.cars} carId={car.id} type={kind === "fillUp" ? "fuel" : "other"} onClose={props.onClose} />;
}

/** The reading form, opened once the car's readings (which a new one is checked against) are read. */
function NewReading(props: { car: Car; onClose: () => void }) {
  const readings = useCarReadings(props.car.id);
  if (!readings) return null;
  return <ReadingForm carId={props.car.id} carName={carTitle(props.car)} readings={readings} onClose={props.onClose} />;
}

/** The form of a new modification, opened once what it needs of the car (its other modifications and its readings) is read. */
function NewMod(props: { car: Car; onClose: () => void }) {
  const { car } = props;
  const mods = useCarMods(car.id);
  const readings = useCarReadings(car.id);
  if (!mods || !readings) return null;
  return <ModForm carId={car.id} carName={carTitle(car)} mods={mods} photos={[]} readings={readings} onClose={props.onClose} />;
}
