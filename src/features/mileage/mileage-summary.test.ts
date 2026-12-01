import { describe, expect, it } from "vitest";
import type { Reading, Service } from "@/domain/mileage";
import { distanceSince, needsAttention, summarizeMileage } from "./mileage-summary";

const reading = (id: number, date: string, km: number, extra: Partial<Reading> = {}): Reading => ({
  id,
  carId: 1,
  date,
  km,
  createdAt: id,
  ...extra,
});
const service = (id: number, date: string, km?: number): Service => ({ id, carId: 1, date, km, notes: "", createdAt: id });

describe("mileage summary", () => {
  const readings = [reading(3, "2026-05-01", 14_000), reading(1, "2026-01-01", 10_000), reading(2, "2026-03-01", 12_000, { modId: 9 })];

  it("puts together what the screens show", () => {
    const summary = summarizeMileage({}, readings, [service(1, "2026-01-01", 10_000)], "2026-05-10");
    expect(summary.readings.map((r) => r.id)).toEqual([1, 2, 3]);
    expect(summary.current?.km).toBe(14_000);
    expect(summary.perMonth).toBeCloseTo((4000 / 120) * (365.25 / 12), 5);
    expect(summary.perYear).toBeCloseTo(summary.perMonth! * 12, 5);
    expect(summary.months).toHaveLength(12);
    expect(summary.months[11].month).toBe("2026-05");
    expect(summary.tracked).toEqual({ km: 4000, days: 120 });
    expect(summary.interval).toEqual({ everyKm: 10_000, everyMonths: 12 });
    expect(summary.intervalIsDefault).toBe(true);
    expect(summary.sinceService).toBe(4000);
    expect(summary.outlook?.dueKm).toBe(20_000);
    expect(summary.reminder).toEqual({ due: false, daysSince: 9 });
    expect(distanceSince(summary, readings[2])).toBe(2000);
    expect(distanceSince(summary, undefined)).toBeUndefined();
  });

  it("uses the car's own interval when it has one", () => {
    const summary = summarizeMileage({ serviceInterval: { everyMonths: 6 } }, readings, [service(1, "2025-12-01")], "2026-05-10");
    expect(summary.intervalIsDefault).toBe(false);
    expect(summary.outlook).toMatchObject({ state: "soon", dueDate: "2026-06-01" });
    expect(needsAttention(summary)).toBe(true);
  });

  it("with nothing logged, knows no service and does not nag", () => {
    const summary = summarizeMileage({}, [], [], "2026-05-10");
    expect(summary.current).toBeUndefined();
    expect(summary.perMonth).toBeUndefined();
    expect(summary.outlook).toBeUndefined();
    expect(summary.reminder.due).toBe(false);
    expect(needsAttention(summary)).toBe(false);
  });

  it("estimates the distance since a service logged without an odometer", () => {
    const summary = summarizeMileage({}, readings, [service(1, "2026-02-01")], "2026-05-10");
    expect(summary.sinceService).toBeCloseTo(14_000 - (10_000 + (2000 * 31) / 59), 5);
    expect(summary.outlook?.estimated).toBe(true);
  });
});
