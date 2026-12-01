import { useTranslation } from "react-i18next";
import { switchTo } from "@/app/router";
import { PillSelect } from "@/components/ui/pill-select";
import { useCars } from "@/data/cars";
import { carTitle, type Car } from "@/domain/car";

/**
 * The car's name as a pill in the header; tapping it lists the other cars and
 * jumps to the same tab of the one chosen. The phone's own picker does the listing.
 */
export function CarSwitcher(props: { car: Car; pathFor: (carId: number) => string }) {
  const { t } = useTranslation();
  const cars = useCars() ?? [props.car];
  return (
    <PillSelect
      label={t("car.switch")}
      value={String(props.car.id)}
      options={cars.map((car) => ({ value: String(car.id), label: carTitle(car) }))}
      // in place of the current address, like the tabs: back leaves the cars instead of walking through them
      onChange={(id) => switchTo(props.pathFor(Number(id)))}
      className="max-w-[55%]"
    >
      {carTitle(props.car)}
    </PillSelect>
  );
}
