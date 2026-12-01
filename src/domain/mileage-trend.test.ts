import { describe, expect, it } from "vitest";
import type { Cost } from "./costs";
import { aheadAtPace, consumptionTrend, monthlyTrend, odometerTrend } from "./mileage-trend";

const TODAY = "2026-11-27";
// 1.000 km a month since January
const readings = [
  { date: "2026-01-15", km: 20000 },
  { date: "2026-04-15", km: 23000 },
  { date: "2026-07-15", km: 26000 },
  { date: "2026-10-15", km: 29000 },
  { date: "2026-11-20", km: 29900 },
];

describe("the odometer over time", () => {
  it("keeps the readings of the stretch, starting with the odometer on its first day", () => {
    const trend = odometerTrend(readings, "6m", TODAY, { pace: 1000, roundKm: 10000 });
    expect(trend?.from).toBe("2026-05-27");
    expect(trend?.to).toBe("2027-02-27");
    expect(trend?.history[0].day).toBe("2026-05-27");
    expect(trend?.history[0].km).toBeCloseTo(24400, -2);
    expect(trend?.history.slice(1).map((p) => p.day)).toEqual(["2026-07-15", "2026-10-15", "2026-11-20"]);
    expect(odometerTrend(readings, "all", TODAY, { pace: 1000, roundKm: 10000 })?.from).toBe("2026-01-15");
  });

  it("carries the odometer on at the average pace, with the milestones on the way", () => {
    const trend = odometerTrend(readings, "1y", TODAY, { pace: 1000, serviceDue: { km: 35000 }, roundKm: 10000 });
    expect(trend?.projection[0]).toEqual({ day: "2026-11-20", km: 29900 });
    expect(trend?.projection[1].day).toBe("2027-05-27");
    expect(trend?.projection[1].km).toBeCloseTo(29900 + (1000 * 188) / (365.25 / 12), 0);
    // 30.000 km came three days after the last reading, before today: no longer an expectation
    expect(trend?.milestones.map((m) => [m.kind, m.km, m.day.slice(0, 7)])).toEqual([["service", 35000, "2027-04"]]);
    expect(odometerTrend(readings, "1y", TODAY, { pace: 200, roundKm: 10000 })?.milestones.map((m) => m.km)).toEqual([30000]);
    expect(trend?.aheadMonths).toBe(6);
    // a service due by date before the pace reaches its odometer is due then
    const byDate = odometerTrend(readings, "1y", TODAY, { pace: 1000, serviceDue: { km: 35000, date: "2027-03-29" }, roundKm: 10000 });
    expect(byDate?.milestones).toMatchObject([{ kind: "service", day: "2027-03-29", byDate: true }]);
    // overdue by distance, though the date is ahead: no milestone
    expect(odometerTrend(readings, "1y", TODAY, { pace: 1000, serviceDue: { km: 29000, date: "2027-03-01" } })?.milestones).toEqual([]);
    // a round number stays when the service it shares a number with comes first by date
    const early = odometerTrend(readings, "all", TODAY, { pace: 1000, serviceDue: { km: 40000, date: "2027-06-01" }, roundKm: 10000 });
    expect(early?.milestones.map((m) => [m.kind, m.km])).toEqual([
      ["service", expect.any(Number)],
      ["round", 40000],
    ]);
  });

  it("has no projection without a pace, and nothing at all without readings", () => {
    expect(odometerTrend(readings, "6m", TODAY, { roundKm: 10000 })?.projection).toEqual([]);
    expect(odometerTrend([], "6m", TODAY, { pace: 1000, roundKm: 10000 })).toBeUndefined();
  });

  it("starts the projection where the stretch starts when the last reading is older", () => {
    const old = [
      { date: "2025-01-01", km: 10000 },
      { date: "2025-03-01", km: 12000 },
    ];
    const trend = odometerTrend(old, "6m", TODAY, { pace: 1000, serviceDue: { km: 13000 }, roundKm: 10000 });
    expect(trend?.history).toEqual([]);
    expect(trend?.projection[0].day).toBe("2026-05-27");
    // the service and the round numbers the pace passed before today are not expected any more
    expect(trend?.milestones).toEqual([]);
    // a service due right on a round number is one milestone
    expect(
      odometerTrend(readings, "1y", TODAY, { pace: 200, serviceDue: { km: 30000 }, roundKm: 10000 })?.milestones.map((m) => m.kind),
    ).toEqual(["service"]);
  });
});

describe("distance per month", () => {
  it("gives the months of the stretch and the ones ahead at the pace", () => {
    const bars = monthlyTrend(readings, "6m", TODAY, 1000);
    expect(bars).toHaveLength(6 + 3);
    expect(bars[5]).toMatchObject({ month: "2026-11", projected: false });
    expect(bars[6]).toEqual({ month: "2026-12", km: 1000, partial: false, projected: true });
    expect(monthlyTrend(readings, "all", TODAY, undefined)).toHaveLength(11);
    expect(monthlyTrend([], "1y", TODAY, 1000)).toEqual([]);
  });
});

describe("consumption over time and ahead", () => {
  const fill = (id: number, date: string, liters: number, km: number): Cost => ({
    id,
    carId: 1,
    type: "fuel",
    amount: liters * 6,
    date,
    note: "",
    liters,
    km,
    createdAt: 0,
  });
  it("gives each measured stretch of the range and their average", () => {
    const costs = [
      fill(1, "2026-03-01", 40, 20000),
      fill(2, "2026-03-20", 40, 20400),
      { ...fill(5, "2026-09-25", 0, 0), liters: undefined, km: undefined }, // litres unknown: the months between can't be measured
      fill(3, "2026-10-01", 40, 24000),
      fill(4, "2026-10-20", 50, 24600),
    ];
    expect(consumptionTrend(costs, "6m", TODAY)).toEqual({ points: [{ day: "2026-10-20", kmPerLiter: 12 }], average: 12 });
    expect(consumptionTrend(costs, "all", TODAY).points.map((p) => p.day)).toEqual(["2026-03-20", "2026-10-20"]);
    expect(consumptionTrend([], "all", TODAY)).toEqual({ points: [], average: undefined });
    // many fill-ups: one point a month
    const many = Array.from({ length: 70 }, (_, i) =>
      fill(
        100 + i,
        "2026-" + String(1 + Math.floor(i / 7)).padStart(2, "0") + "-" + String(1 + (i % 7) * 3).padStart(2, "0"),
        40,
        20000 + i * 400,
      ),
    );
    const monthly = consumptionTrend(many, "all", TODAY).points;
    expect(monthly).toHaveLength(10);
    expect(monthly[1]).toEqual({ day: "2026-02-15", kmPerLiter: 10 });
  });

  it("tells what the months ahead take at the pace", () => {
    expect(aheadAtPace(1000, 12)).toEqual({ km: 12000 });
    expect(aheadAtPace(1000, 12, { kmPerLiter: 10, costPerKm: 0.6 })).toEqual({ km: 12000, liters: 1200, fuelCost: 7200 });
  });
});
