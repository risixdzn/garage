import { describe, expect, it } from "vitest";
import {
  addMonths,
  averagePerMonth,
  conflictingReading,
  dayFromNumber,
  dayNumber,
  lastServiceOf,
  monthlyDistances,
  odometerAt,
  readingReminder,
  serviceOutlook,
  sortReadings,
} from "./mileage";
import { formatDistance, fromKm, toKm, unitForLocale } from "./distance";

const r = (date: string, km: number, id = 0) => ({ id, date, km });

describe("days", () => {
  it("counts days and months", () => {
    expect(dayNumber("1970-01-02")).toBe(1);
    expect(dayFromNumber(dayNumber("2026-03-01") - 1)).toBe("2026-02-28");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-11-15", 2)).toBe("2027-01-15");
    expect(addMonths("2026-03-01", -3)).toBe("2025-12-01");
  });
});

describe("odometer", () => {
  const readings = sortReadings([r("2026-03-01", 11_000), r("2026-01-01", 10_000), r("2026-05-01", 11_600)]);

  it("sorts and draws a straight line between readings", () => {
    expect(readings.map((x) => x.km)).toEqual([10_000, 11_000, 11_600]);
    expect(odometerAt(readings, "2026-01-01")).toBe(10_000);
    expect(odometerAt(readings, "2026-05-01")).toBe(11_600);
    expect(odometerAt(readings, "2026-04-01")).toBeCloseTo(11_000 + (600 * 31) / 61, 5);
    expect(odometerAt(readings, "2025-12-31")).toBeUndefined();
    expect(odometerAt(readings, "2026-05-02")).toBeUndefined();
    expect(odometerAt([], "2026-05-02")).toBeUndefined();
  });

  it("counts the distance driven on the first reading's day, and on the 1st for that month", () => {
    const sameDay = sortReadings([r("2026-02-03", 100), r("2026-02-03", 600), r("2026-02-20", 700)]);
    expect(odometerAt(sameDay, "2026-02-03", "start")).toBe(100);
    expect(odometerAt(sameDay, "2026-02-03")).toBe(600);
    expect(monthlyDistances(sameDay, "2026-02-25", 1)[0].km).toBe(600);
    const onFirst = sortReadings([r("2026-02-20", 0), r("2026-03-01", 100), r("2026-03-01", 300), r("2026-03-31", 400)]);
    const [feb, mar] = monthlyDistances(onFirst, "2026-03-31", 2);
    expect(feb.km).toBe(100);
    expect(mar.km).toBe(300);
  });

  it("averages per month once readings span two weeks", () => {
    expect(averagePerMonth(readings)).toBeCloseTo((1600 / 120) * (365.25 / 12), 5);
    expect(averagePerMonth([r("2026-01-01", 10), r("2026-01-10", 500)])).toBeUndefined();
    expect(averagePerMonth([r("2026-01-01", 10)])).toBeUndefined();
  });

  it("splits distance into months, marking months the readings only partly cover", () => {
    const months = monthlyDistances(readings, "2026-06-10", 7);
    expect(months.map((m) => m.month)).toEqual(["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]);
    expect(months[0]).toEqual({ month: "2025-12", partial: true });
    expect(months[1].km).toBeCloseTo((1000 * 31) / 59, 5);
    expect(months[1].partial).toBe(false);
    expect(months[3].km).toBeCloseTo((600 * 31) / 61, 5);
    // May is covered only on its first day (readings end 2026-05-01)
    expect(months[5]).toEqual({ month: "2026-05", partial: true });
    const total = months.reduce((sum, m) => sum + (m.km ?? 0), 0);
    expect(total).toBeCloseTo(1600, 5);
  });

  it("asks for a reading once the last is a month old", () => {
    expect(readingReminder([], "2026-06-01")).toEqual({ due: false }); // tracking starts with the first reading
    expect(readingReminder(readings, "2026-05-30")).toEqual({ due: false, daysSince: 29 });
    expect(readingReminder(readings, "2026-05-31")).toEqual({ due: true, daysSince: 30 });
  });

  it("refuses readings that would make the odometer go backwards", () => {
    const list = [r("2026-01-01", 10_000, 1), r("2026-03-01", 11_000, 2)];
    expect(conflictingReading(list, { date: "2026-02-01", km: 9_000 })?.id).toBe(1);
    expect(conflictingReading(list, { date: "2026-02-01", km: 12_000 })?.id).toBe(2);
    expect(conflictingReading(list, { date: "2026-02-01", km: 10_500 })).toBeUndefined();
    expect(conflictingReading(list, { date: "2026-03-01", km: 9_000 }, 2)?.id).toBe(1);
    expect(conflictingReading(list, { date: "2026-04-01", km: 10_900 }, 2)).toBeUndefined(); // editing reading 2 itself
    // the closest conflict is named: the latest higher reading before
    expect(conflictingReading([...list, r("2026-02-01", 10_500, 3)], { date: "2026-05-01", km: 100 })?.id).toBe(2);
    // …or the earliest lower one after
    expect(conflictingReading([...list, r("2026-02-01", 10_500, 3)], { date: "2025-12-01", km: 20_000 })?.id).toBe(1);
  });
});

describe("service", () => {
  const readings = sortReadings([r("2026-01-01", 10_000), r("2026-05-01", 14_000)]); // ~1,000 km a month
  const interval = { everyKm: 10_000, everyMonths: 12 };

  it("is unknown until a service is logged", () => {
    expect(serviceOutlook(undefined, interval, readings, "2026-05-01")).toBeUndefined();
  });

  it("is due by distance or by time, whichever comes first", () => {
    const outlook = serviceOutlook({ date: "2026-01-01", km: 10_000 }, interval, readings, "2026-05-01");
    expect(outlook).toMatchObject({ state: "ok", dueKm: 20_000, kmLeft: 6_000, dueDate: "2027-01-01" });
    // 6,000 km at ~1,000 a month: about six months after the last reading, before the year runs out
    expect(outlook?.expectedDate?.slice(0, 7)).toBe("2026-10");
    expect(outlook?.planBy).toBe(outlook?.expectedDate);
  });

  it("is soon within the last tenth of the distance or the last month, and overdue after", () => {
    expect(serviceOutlook({ date: "2026-01-01", km: 5_000 }, interval, readings, "2026-05-01")?.state).toBe("soon"); // 1,000 km left
    expect(serviceOutlook({ date: "2026-01-01", km: 3_000 }, interval, readings, "2026-05-01")?.state).toBe("overdue");
    expect(serviceOutlook({ date: "2025-05-20", km: 13_500 }, interval, readings, "2026-05-01")?.state).toBe("soon"); // 19 days left
    expect(serviceOutlook({ date: "2025-04-01" }, interval, readings, "2026-05-01")).toMatchObject({
      state: "overdue",
      dueDate: "2026-04-01",
    });
  });

  it("works with only months, or only kilometres", () => {
    expect(serviceOutlook({ date: "2026-01-01", km: 10_000 }, { everyMonths: 6 }, readings, "2026-06-05")).toMatchObject({
      state: "soon", // 26 days left
      dueDate: "2026-07-01",
      planBy: "2026-07-01",
    });
    // a service without an odometer: its km is estimated from the readings around it
    expect(serviceOutlook({ date: "2026-01-01" }, { everyKm: 5_000 }, readings, "2026-05-01")).toMatchObject({
      state: "soon", // 1,000 km left at ~1,000 a month: expected within the month
      estimated: true,
      dueKm: 15_000,
      kmLeft: 1_000,
    });
    // …and when no reading covers its date, nothing can be told
    expect(serviceOutlook({ date: "2025-06-01" }, { everyKm: 5_000 }, readings, "2026-05-01")).toEqual({ state: "unknown" });
  });

  it("exactly at the due distance is due now, not overdue", () => {
    expect(serviceOutlook({ date: "2026-01-01", km: 4_000 }, interval, readings, "2026-05-01")).toMatchObject({ kmLeft: 0, state: "soon" });
  });

  it("a stale last reading still turns overdue once the expected day has passed", () => {
    const stale = sortReadings([r("2026-01-01", 10_000), r("2026-06-01", 15_000)]);
    const outlook = serviceOutlook({ date: "2026-01-01", km: 10_000 }, { everyKm: 5_500 }, stale, "2026-11-23");
    expect(outlook?.kmLeft).toBe(500);
    expect(outlook?.state).toBe("overdue");
  });

  it("the last service is the latest by date", () => {
    const services = [
      { date: "2026-01-01", createdAt: 5 },
      { date: "2026-03-01", createdAt: 1 },
      { date: "2026-03-01", createdAt: 2 },
    ];
    expect(lastServiceOf(services)).toBe(services[2]);
    expect(lastServiceOf([])).toBeUndefined();
  });
});

describe("distance units", () => {
  it("converts both ways without losing typed numbers", () => {
    expect(fromKm(toKm(7_671, "mi"), "mi")).toBeCloseTo(7_671, 9);
    expect(toKm(10, "km")).toBe(10);
    expect(formatDistance(toKm(7_671, "mi"), "mi", "en-US")).toBe("7,671 mi");
    expect(formatDistance(12_345.4, "km", "pt-BR")).toBe("12.345 km");
  });
  it("picks miles only where roads use them", () => {
    expect(unitForLocale("en-US")).toBe("mi");
    expect(unitForLocale("en-GB")).toBe("mi");
    expect(unitForLocale("pt-BR")).toBe("km");
    expect(unitForLocale("en")).toBe("mi");
    expect(unitForLocale("pt")).toBe("km");
    expect(unitForLocale("de-DE")).toBe("km");
  });
});
