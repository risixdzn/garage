import { useAllMileage } from "@/data/mileage";
import type { Car } from "@/domain/car";
import { today } from "@/domain/dates";
import type { MileageSignals } from "@/domain/mileage";
import { summarizeMileage } from "./mileage-summary";

/** For each car, whether a reading is due and how its service stands; undefined while loading. */
export function useGarageAttention(cars: Car[] | undefined): Map<number, MileageSignals> | undefined {
  const all = useAllMileage();
  if (!cars || !all) return undefined;
  const day = today();
  return new Map(
    cars.map((car) => {
      const summary = summarizeMileage(
        car,
        all.readings.filter((reading) => reading.carId === car.id),
        all.services.filter((service) => service.carId === car.id),
        day,
      );
      return [car.id, { reminder: summary.reminder, outlook: summary.outlook }];
    }),
  );
}
