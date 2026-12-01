import type { Car } from "@/domain/car";
import type { MileageSignals, Reading, Service } from "@/domain/mileage";
import type { Mod } from "@/domain/mod";
import { modsOverview, type ModsOverview } from "@/domain/overview";
import { coverOf, type Photo } from "@/domain/photo";
import { summarizeMileage } from "@/features/mileage/mileage-summary";

/** Everything stored that the home draws the cars from. */
export interface GarageContents {
  cars: readonly Car[];
  mods: readonly Mod[];
  photos: readonly Photo[];
  readings: readonly Reading[];
  services: readonly Service[];
}

/** A car as the home shows it: its picture, where its odometer stands, and what its numbers say. */
export interface CarAtAGlance {
  car: Car;
  cover?: Photo;
  /** What the odometer showed last, in kilometres; absent until a reading is logged. */
  odometer?: number;
  signals: { overview: ModsOverview; mileage: MileageSignals };
}

/** Each car of the garage with what is its own, in the garage's order. */
export function carsAtAGlance(garage: GarageContents, today: string): CarAtAGlance[] {
  return garage.cars.map((car) => {
    const own = <T extends { carId: number }>(all: readonly T[]) => all.filter((each) => each.carId === car.id);
    const mileage = summarizeMileage(car, own(garage.readings), own(garage.services), today);
    return {
      car,
      cover: coverOf(car, own(garage.photos)),
      odometer: mileage.current?.km,
      signals: { overview: modsOverview(own(garage.mods), today), mileage: { reminder: mileage.reminder, outlook: mileage.outlook } },
    };
  });
}
