import { useState } from "react";
import { useSheet } from "@/components/ui/use-sheet";
import { useCars } from "@/data/cars";
import type { Car } from "@/domain/car";
import { QuickAddForm, type QuickAddKind } from "./QuickAddForm";
import { QuickAddMenu } from "./QuickAddMenu";
import { asksForCar, targetCar } from "./target-car";

/**
 * What the "+" beside the bottom bar opens, on every screen: a short menu of
 * the things worth logging, then the form of the one picked. It is for the car
 * in view (`carInView`); with none in view, for the car chosen in the menu,
 * which is remembered while the app is open.
 */
export function QuickAdd(props: { open: boolean; carInView?: number; onClose: () => void }) {
  const cars = useCars();
  const [chosen, setChosen] = useState<number>();
  if (!props.open || !cars) return null;
  return (
    <MenuThenForm
      cars={cars}
      car={targetCar(cars, props.carInView, chosen)}
      onChooseCar={asksForCar(cars, props.carInView) ? setChosen : undefined}
      onClose={props.onClose}
    />
  );
}

/** The menu, and once something is picked its form sliding in as the menu slides out. */
function MenuThenForm(props: { cars: Car[]; car?: Car; onChooseCar?: (carId: number) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<QuickAddKind | null>(null);
  const menu = useSheet(props.onClose);
  return (
    <>
      <QuickAddMenu
        open={menu.open && !picked}
        cars={props.cars}
        car={props.car}
        onChooseCar={props.onChooseCar}
        onPick={setPicked}
        onDismiss={menu.close}
        handingOver={picked !== null}
      />
      {picked && <QuickAddForm kind={picked} car={props.car} cars={props.cars} onClose={props.onClose} />}
    </>
  );
}
