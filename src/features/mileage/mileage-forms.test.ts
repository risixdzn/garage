import { describe, expect, it } from "vitest";
import { checkOdometer, checkOptionalOdometer, toInterval, toServiceDraft, type Units } from "./mileage-forms";

const units: Units = {
  day: (day) => "day " + day,
  distance: (km) => Math.round(km) + " km",
  parseDistance: (typed) => (/^\d+$/.test(typed) ? Number(typed) : undefined),
};
const context = {
  readings: [
    { id: 1, date: "2026-01-01", km: 10_000 },
    { id: 2, date: "2026-03-01", km: 11_000 },
  ],
  today: "2026-06-01",
};

describe("odometer", () => {
  it("reads a typed odometer", () => {
    expect(checkOdometer(" 10500 ", "2026-02-01", context, units)).toEqual({ ok: true, value: { date: "2026-02-01", km: 10_500 } });
    expect(checkOptionalOdometer("", "2026-02-01", context, units)).toEqual({ ok: true, value: null });
    expect(checkOptionalOdometer("9000", "2026-02-01", context, units).ok).toBe(false);
  });
  it("says what is wrong", () => {
    expect(checkOdometer("", "2026-02-01", context, units)).toEqual({ ok: false, error: { key: "mileage.errors.needKm" } });
    expect(checkOdometer("12x", "2026-02-01", context, units)).toEqual({
      ok: false,
      error: { key: "mileage.errors.badKm", values: { typed: "12x" } },
    });
    expect(checkOdometer("100", "", context, units)).toEqual({ ok: false, error: { key: "mileage.errors.needDate" } });
    expect(checkOdometer("9000", "2026-02-01", context, units)).toEqual({
      ok: false,
      error: { key: "mileage.errors.backwards", values: { date: "day 2026-01-01", distance: "10000 km" } },
    });
  });
  it("refuses a date after today", () => {
    expect(checkOdometer("12000", "2026-06-02", context, units)).toEqual({ ok: false, error: { key: "mileage.errors.future" } });
    expect(toServiceDraft({ date: "2026-06-02", odometer: "", notes: "" }, context, units)).toEqual({
      ok: false,
      error: { key: "service.errors.future" },
    });
  });

  it("keeps the stored value exactly when the shown text is left as it was", () => {
    const original = { text: "9942", km: 16_000 }; // 16,000 km shown in miles, rounded
    const milesUnits: Units = { ...units, parseDistance: (typed) => Number(typed) * 1.609344 };
    expect(checkOdometer(" 9942 ", "2026-03-01", { ...context, editingId: 2, original }, milesUnits)).toEqual({
      ok: true,
      value: { date: "2026-03-01", km: 16_000 },
    });
    expect(toInterval({ everyKm: "3107", everyMonths: "" }, milesUnits, { text: "3107", km: 5_000 })).toEqual({
      ok: true,
      value: { everyKm: 5_000 },
    });
  });

  it("the reading being edited does not count against itself", () => {
    expect(checkOdometer("10900", "2026-03-01", { ...context, editingId: 2 }, units).ok).toBe(true);
  });
});

describe("service", () => {
  it("takes an optional odometer and trims the notes", () => {
    expect(toServiceDraft({ date: "2026-04-01", odometer: "", notes: " Oil " }, context, units)).toEqual({
      ok: true,
      value: { date: "2026-04-01", km: undefined, notes: "Oil" },
    });
    expect(toServiceDraft({ date: "2026-04-01", odometer: "11500", notes: "" }, context, units)).toEqual({
      ok: true,
      value: { date: "2026-04-01", km: 11_500, notes: "" },
    });
    expect(toServiceDraft({ date: "", odometer: "", notes: "" }, context, units)).toEqual({
      ok: false,
      error: { key: "service.errors.needDate" },
    });
  });
});

describe("interval", () => {
  it("needs at least one, each a positive number", () => {
    expect(toInterval({ everyKm: "10000", everyMonths: "12" }, units)).toEqual({ ok: true, value: { everyKm: 10_000, everyMonths: 12 } });
    expect(toInterval({ everyKm: "", everyMonths: "6" }, units)).toEqual({ ok: true, value: { everyMonths: 6 } });
    expect(toInterval({ everyKm: "", everyMonths: "" }, units)).toEqual({ ok: false, error: { key: "service.errors.needOne" } });
    expect(toInterval({ everyKm: "0", everyMonths: "" }, units)).toEqual({
      ok: false,
      error: { key: "service.errors.badKm", values: { typed: "0" } },
    });
    expect(toInterval({ everyKm: "", everyMonths: "1.5" }, units)).toEqual({
      ok: false,
      error: { key: "service.errors.badMonths", values: { typed: "1.5" } },
    });
  });
});
