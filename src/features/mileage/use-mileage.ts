import { useMemo } from "react";
import { useCarReadings, useCarServices } from "@/data/mileage";
import type { Car } from "@/domain/car";
import { today } from "@/domain/dates";
import type { Service } from "@/domain/mileage";
import { summarizeMileage, type MileageSummary } from "./mileage-summary";

/**
 * A car's readings and services, and what they add up to; undefined while
 * loading. The same object until one of them changes, so that what is drawn
 * from it (every card of a long list gets the readings) is not drawn again
 * for nothing.
 */
export function useMileage(car: Car): (MileageSummary & { services: Service[] }) | undefined {
  const readings = useCarReadings(car.id);
  const services = useCarServices(car.id);
  const day = today(); // a phone keeps the app open for days: the summary is of today, not of the day it was first worked out
  return useMemo(
    () => (readings && services ? { ...summarizeMileage(car, readings, services, day), services } : undefined),
    [car, readings, services, day],
  );
}
