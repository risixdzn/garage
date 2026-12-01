import { describe, expect, it } from "vitest";
import type { Car } from "@/domain/car";
import type { Mod } from "@/domain/mod";
import { carsAtAGlance } from "./cars-at-a-glance";

const TODAY = "2026-11-24";
const car = (id: number): Car => ({ id, name: "car " + id, make: "", model: "", notes: "", createdAt: id });
const mod = (id: number, carId: number, status: Mod["status"]): Mod => ({
  id,
  carId,
  name: "m" + id,
  brand: "",
  category: "",
  priority: "medium",
  status,
  dates: {},
  expenses: [{ label: "", amount: 100 }],
  notes: "",
  links: [],
  dependsOn: [],
  createdAt: id,
  updatedAt: id,
});

describe("the cars at a glance", () => {
  const [golf, fusca] = carsAtAGlance(
    {
      cars: [car(1), car(2)],
      mods: [mod(1, 1, "installed"), mod(2, 1, "planned"), mod(3, 2, "bought")],
      photos: [],
      readings: [
        { id: 1, carId: 1, date: "2026-09-01", km: 30_000, createdAt: 1 },
        { id: 2, carId: 1, date: "2026-11-20", km: 31_500, createdAt: 2 },
      ],
      services: [{ id: 1, carId: 1, date: "2026-11-01", km: 31_000, notes: "", createdAt: 1 }],
    },
    TODAY,
  );

  it("gives each car what is its own: its last odometer, its modifications, how its mileage stands", () => {
    expect(golf).toMatchObject({ car: { id: 1 }, odometer: 31_500 });
    expect(golf.signals.overview).toMatchObject({ spent: 100, planned: 100, counts: { installed: 1, planned: 1, bought: 0 } });
    expect(golf.signals.mileage).toMatchObject({ reminder: { due: false, daysSince: 4 }, outlook: { state: "ok" } });
    expect(fusca.signals.overview.counts).toEqual({ installed: 0, planned: 0, bought: 1 });
  });

  it("says so when a car has no reading, service or picture yet", () => {
    expect(fusca.odometer).toBeUndefined();
    expect(fusca.cover).toBeUndefined();
    expect(fusca.signals.mileage).toEqual({ reminder: { due: false }, outlook: undefined });
  });
});
