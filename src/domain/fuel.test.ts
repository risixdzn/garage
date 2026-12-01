import { describe, expect, it } from "vitest";
import type { Cost } from "./costs";
import { economyStyleForLocale, economyValue, fuelLegs, fuelSummary } from "./fuel";
import { formatVolume, fromLiters, parseVolume, toLiters, volumeUnitForLocale } from "./volume";

let id = 0;
const fill = (date: string, amount: number, liters?: number, km?: number): Cost => ({
  id: ++id,
  carId: 1,
  type: "fuel",
  amount,
  date,
  note: "",
  liters,
  km,
  createdAt: 0,
});

describe("volumes", () => {
  it("convert and write litres and gallons", () => {
    expect(toLiters(10, "gal")).toBeCloseTo(37.854);
    expect(fromLiters(toLiters(12.3, "gal"), "gal")).toBeCloseTo(12.3);
    expect(formatVolume(40.5, "l", "pt-BR")).toBe("40,5 L");
    expect(formatVolume(40.5, "gal", "en-US")).toBe("10.7 gal");
    expect(volumeUnitForLocale("en-US")).toBe("gal");
    // a pump's three decimals are decimals in either language
    expect(parseVolume("40,123", "l", "en-US")).toBe(40.123);
    expect(parseVolume("40.123", "l", "pt-BR")).toBe(40.123);
    expect(parseVolume("42", "l", "pt-BR")).toBe(42);
    expect(parseVolume("10", "gal", "en-US")).toBeCloseTo(37.854);
    expect(parseVolume("muito", "l", "pt-BR")).toBeUndefined();
    expect(parseVolume("99999", "l", "pt-BR")).toBeUndefined();
    expect(volumeUnitForLocale("pt-BR")).toBe("l");
  });
});

describe("fuel consumption", () => {
  it("measures from one fill-up with an odometer to the next, with the fuel that went in after the first", () => {
    const costs = [
      fill("2026-09-01", 250, 40, 30000),
      fill("2026-09-15", 260, 42, 30420), // 420 km on 42 L
      fill("2026-09-20", 60, 10), // topped up, no odometer
      fill("2026-10-01", 240, 38, 30900), // 480 km on 48 L
    ];
    expect(fuelLegs(costs)).toEqual([
      { date: "2026-09-15", km: 420, liters: 42, amount: 260 },
      { date: "2026-10-01", km: 480, liters: 48, amount: 300 },
    ]);
    const summary = fuelSummary(costs);
    expect(summary.average).toEqual({ kmPerLiter: 10, costPerKm: 560 / 900, pricePerLiter: 560 / 90, km: 900, liters: 90 });
    expect(summary.complete).toBe(3);
    expect(summary.last).toMatchObject({ kmPerLiter: 10, date: "2026-10-01" });
    expect(summary.lastVersusAverage).toBeCloseTo(0);
  });

  it("starts over after a fill-up whose litres are not known, and ignores other costs", () => {
    const costs = [
      fill("2026-09-01", 250, 40, 30000),
      fill("2026-09-10", 100), // how much went in is anyone's guess
      fill("2026-09-15", 260, 42, 30420),
      fill("2026-10-01", 240, 40, 30900),
      { ...fill("2026-10-02", 900, 50, 31000), type: "insurance" as const },
    ];
    expect(fuelLegs(costs)).toEqual([{ date: "2026-10-01", km: 480, liters: 40, amount: 240 }]);
    expect(fuelSummary(costs).lastVersusAverage).toBeUndefined();
  });

  it("counts fill-ups at the same odometer as one, and leaves a recurring fuel cost's payments out", () => {
    const costs = [
      fill("2026-09-01", 250, 40, 30000),
      fill("2026-09-15", 120, 20, 30400),
      fill("2026-09-15", 90, 15, 30400), // the second pump, same stop
      { ...fill("2026-09-20", 500), recurringId: 7, due: "2026-09-20" }, // a fuel card's monthly bill
      fill("2026-10-01", 180, 30, 30800),
    ];
    expect(fuelLegs(costs)).toEqual([
      { date: "2026-09-15", km: 400, liters: 35, amount: 210 },
      { date: "2026-10-01", km: 400, liters: 30, amount: 180 },
    ]);
  });

  it("does not mistake a fresh start at some odometer for a top-up of the last stretch", () => {
    const costs = [
      fill("2026-09-01", 250, 40, 30000),
      fill("2026-09-15", 120, 20, 30400),
      fill("2026-09-20", 100, undefined, 30800), // litres unknown: starts over here
      fill("2026-09-20", 90, 15, 30800),
      fill("2026-10-01", 180, 30, 31200),
    ];
    expect(fuelLegs(costs)).toEqual([
      { date: "2026-09-15", km: 400, liters: 20, amount: 120 },
      { date: "2026-10-01", km: 400, liters: 30, amount: 180 },
    ]);
  });

  it("says nothing until two fill-ups have an odometer, or when the odometer goes backwards", () => {
    expect(fuelSummary([fill("2026-09-01", 250, 40, 30000)])).toEqual({ complete: 1 });
    expect(fuelSummary([fill("2026-09-01", 250, 40), fill("2026-09-10", 250, 40)])).toEqual({ complete: 0 });
    expect(fuelLegs([fill("2026-09-01", 250, 40, 30000), fill("2026-09-10", 250, 40, 29000), fill("2026-09-20", 250, 30, 29300)])).toEqual([
      { date: "2026-09-20", km: 300, liters: 30, amount: 250 },
    ]);
  });

  it("writes it in the chosen units and style", () => {
    expect(economyValue(10, "km", "l", "perVolume")).toBe(10);
    expect(economyValue(10, "mi", "gal", "perVolume")).toBeCloseTo(23.52, 2); // mpg
    expect(economyValue(10, "km", "l", "per100")).toBe(10); // L/100 km
    expect(economyValue(12.5, "km", "l", "per100")).toBe(8);
    expect(economyValue(10, "mi", "gal", "per100")).toBeCloseTo(4.25, 2); // gal/100 mi
    expect(economyStyleForLocale("pt-BR")).toBe("perVolume");
    expect(economyStyleForLocale("en-US")).toBe("perVolume");
    expect(economyStyleForLocale("de-DE")).toBe("per100");
  });
});
