import { describe, expect, it } from "vitest";
import type { Cost, Recurring } from "@/domain/costs";
import {
  applyPreset,
  asksForFuel,
  asksForScope,
  fuelContext,
  initialCostForm,
  initialPaymentForm,
  presetOf,
  pricePerLiter,
  setDate,
  toCostDraft,
  toPayment,
  toRecurringDraft,
  toggleMonth,
  type CostFormState,
  type FuelUnits,
} from "./cost-form";

const today = "2026-11-26";
const noFuel = { liters: "", odometer: "" };
const fresh = (change: Partial<CostFormState> = {}): CostFormState => ({
  ...initialCostForm({ carId: 1, today, locale: "pt-BR", fuel: noFuel }),
  ...change,
});

// the screen's units, here litres and kilometres typed as plain numbers
const units: FuelUnits = {
  day: (day) => "day " + day,
  distance: (km) => km + " km",
  parseDistance: (typed) => (/^\d+$/.test(typed) ? Number(typed) : undefined),
  parseVolume: (typed) => (/^-?\d+(,\d+)?$/.test(typed) ? Number(typed.replace(",", ".")) : undefined),
};
const readings = [
  { id: 1, carId: 1, date: "2026-10-01", km: 52_000, createdAt: 0 },
  { id: 2, carId: 1, date: "2026-11-10", km: 52_600, costId: 4, createdAt: 0 },
  { id: 3, carId: 1, date: "2026-11-20", km: 53_000, createdAt: 0 },
];
/** Checking a new cost against the car's readings. */
const context = fuelContext(undefined, noFuel, readings, today);
const fillUp: Cost = { id: 4, carId: 1, type: "fuel", amount: 250, date: "2026-11-10", note: "", liters: 40, km: 52_600, createdAt: 0 };

const insurance: Recurring = {
  id: 7,
  carId: 2,
  type: "insurance",
  amount: 900.5,
  months: [2, 5, 8, 11],
  start: "2026-02-10",
  note: "Porto",
  createdAt: 0,
};

const payment = (change: Partial<Cost> = {}): Cost => ({
  id: 3,
  carId: 2,
  type: "insurance",
  amount: 950,
  date: "2026-05-12",
  note: "com juros",
  recurringId: 7,
  due: "2026-05-10",
  createdAt: 0,
  ...change,
});

describe("starting the cost form", () => {
  it("starts a new cost as fuel paid once today, on the given car, in this month", () => {
    expect(fresh()).toEqual({
      carId: 1,
      type: "fuel",
      amount: "",
      date: today,
      note: "",
      repeat: "once",
      months: [11],
      end: "",
      scope: "fromToday",
      liters: "",
      odometer: "",
    });
  });

  it("starts a new cost as another kind when told, and an edited one as what it is", () => {
    expect(initialCostForm({ carId: 1, type: "other", today, locale: "pt-BR", fuel: noFuel })).toEqual(fresh({ type: "other" }));
    expect(initialCostForm({ carId: 1, type: "other", cost: fillUp, today, locale: "pt-BR", fuel: noFuel }).type).toBe("fuel");
  });

  it("starts a new cost as a recurring one when told, and an edited one as what it is", () => {
    const asked = { carId: 1, type: "insurance", repeat: "recurring", today, locale: "pt-BR", fuel: noFuel } as const;
    expect(initialCostForm(asked)).toEqual(fresh({ type: "insurance", repeat: "recurring" }));
    expect(initialCostForm({ ...asked, cost: fillUp }).repeat).toBe("once");
  });

  it("fills in a one-off payment, its amount written the language's way", () => {
    const cost: Cost = { id: 4, carId: 3, type: "wash", amount: 45.5, date: "2026-03-02", note: "Lava-rápido", createdAt: 0 };
    expect(initialCostForm({ carId: 1, cost, today, locale: "pt-BR", fuel: noFuel })).toEqual({
      carId: 3,
      type: "wash",
      amount: "45,5",
      date: "2026-03-02",
      note: "Lava-rápido",
      repeat: "once",
      months: [3],
      end: "",
      scope: "fromToday",
      liters: "",
      odometer: "",
    });
  });

  it("fills in a fill-up's litres and odometer as the screen writes them", () => {
    const form = initialCostForm({ carId: 9, cost: fillUp, today, locale: "pt-BR", fuel: { liters: "10,567", odometer: "32685" } });
    expect(form).toMatchObject({ carId: 1, type: "fuel", repeat: "once", liters: "10,567", odometer: "32685" });
  });

  it("fills in a recurring cost, its first payment as the date", () => {
    expect(initialCostForm({ carId: 1, recurring: { ...insurance, end: "2027-12-31" }, today, locale: "en-US", fuel: noFuel })).toEqual({
      carId: 2,
      type: "insurance",
      amount: "900.5",
      date: "2026-02-10",
      note: "Porto",
      repeat: "recurring",
      months: [2, 5, 8, 11],
      end: "2027-12-31",
      scope: "fromToday",
      liters: "",
      odometer: "",
    });
  });

  it("asks whether an edit rewrites the past only for a recurring cost that already fell due", () => {
    expect(asksForScope(insurance, today)).toBe(true);
    expect(asksForScope({ ...insurance, start: "2026-12-10" }, today)).toBe(false);
    expect(asksForScope(undefined, today)).toBe(false);
  });
});

describe("picking the months", () => {
  it("counts the quick choices from the first payment's month", () => {
    const form = fresh({ date: "2026-02-10" });
    expect(applyPreset(form, "monthly").months).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(applyPreset(form, "quarterly").months).toEqual([2, 5, 8, 11]);
    expect(applyPreset(form, "twiceAYear").months).toEqual([2, 8]);
    expect(applyPreset(form, "yearly").months).toEqual([2]);
  });

  it("counts from the first month chosen while the date can't be read", () => {
    expect(applyPreset(fresh({ date: "" }), "twiceAYear").months).toEqual([5, 11]);
  });

  it("knows which quick choice the months are, if any", () => {
    expect(presetOf(fresh({ date: "2026-02-10", months: [2, 5, 8, 11] }))).toBe("quarterly");
    expect(presetOf(fresh({ date: "2026-02-10", months: [2] }))).toBe("yearly");
    expect(presetOf(fresh({ date: "2026-02-10", months: [3] }))).toBeUndefined();
    expect(presetOf(fresh({ date: "2026-02-10", months: [2, 3] }))).toBeUndefined();
  });

  it("starts a new cost as once a year, in its date's month", () => {
    expect(presetOf(fresh())).toBe("yearly");
  });

  it("moves months of a quick choice with the date, and leaves hand-picked ones alone", () => {
    expect(setDate(fresh({ repeat: "recurring" }), "2027-01-20")).toMatchObject({ date: "2027-01-20", months: [1] });
    const quarterly = fresh({ date: "2026-02-10", months: [2, 5, 8, 11] });
    expect(setDate(quarterly, "2026-03-10").months).toEqual([3, 6, 9, 12]);
    const handPicked = fresh({ date: "2026-02-10", months: [2, 3] });
    expect(setDate(handPicked, "2026-04-10")).toEqual({ ...handPicked, date: "2026-04-10" });
  });

  it("keeps the months while the new date can't be read, and picks up from there", () => {
    const cleared = setDate(fresh({ date: "2026-02-10", months: [2] }), "");
    expect(cleared.months).toEqual([2]);
    expect(setDate(cleared, "2026-06-10").months).toEqual([6]);
  });

  it("turns months on and off, in order, but never the last one off", () => {
    const form = fresh({ months: [5] });
    expect(toggleMonth(form, 2).months).toEqual([2, 5]);
    expect(toggleMonth(toggleMonth(form, 2), 5).months).toEqual([2]);
    expect(toggleMonth(form, 5)).toBe(form);
  });
});

describe("a one-off payment from the form", () => {
  it("reads the amount the language's way and trims the note", () => {
    expect(
      toCostDraft(fresh({ type: "tax", amount: "1.234,56", date: "2026-01-15", note: "  IPVA 2026 " }), "pt-BR", context, units),
    ).toEqual({
      ok: true,
      value: { type: "tax", amount: 1234.56, date: "2026-01-15", note: "IPVA 2026" },
    });
  });

  it("needs an amount above zero", () => {
    expect(toCostDraft(fresh({ amount: " " }), "pt-BR", context, units)).toEqual({ ok: false, error: { key: "costs.errors.needAmount" } });
    expect(toCostDraft(fresh({ amount: "0" }), "pt-BR", context, units)).toEqual({ ok: false, error: { key: "costs.errors.needAmount" } });
    expect(toCostDraft(fresh({ amount: "-50" }), "pt-BR", context, units)).toEqual({ ok: false, error: { key: "costs.errors.negative" } });
    expect(toCostDraft(fresh({ amount: " caro " }), "pt-BR", context, units)).toEqual({
      ok: false,
      error: { key: "costs.errors.badAmount", values: { typed: "caro" } },
    });
  });

  it("needs a date", () => {
    expect(toCostDraft(fresh({ amount: "50", date: "" }), "pt-BR", context, units)).toEqual({
      ok: false,
      error: { key: "costs.errors.badDate" },
    });
  });
});

describe("a fill-up from the form", () => {
  const form = fresh({ amount: "250", date: "2026-11-25" });

  it("asks for litres and odometer only for fuel paid once", () => {
    expect(asksForFuel(fresh())).toBe(true);
    expect(asksForFuel(fresh({ type: "wash" }))).toBe(false);
    expect(asksForFuel(fresh({ repeat: "recurring" }))).toBe(false);
  });

  it("takes the litres and the odometer, both optional", () => {
    expect(toCostDraft({ ...form, liters: " 40,5 ", odometer: " 53400 " }, "pt-BR", context, units)).toEqual({
      ok: true,
      value: { type: "fuel", amount: 250, date: "2026-11-25", note: "", liters: 40.5, km: 53_400 },
    });
    const bare = toCostDraft(form, "pt-BR", context, units);
    expect(bare).toEqual({ ok: true, value: { type: "fuel", amount: 250, date: "2026-11-25", note: "" } });
    expect(bare.ok && "liters" in bare.value).toBe(false);
    expect(bare.ok && "km" in bare.value).toBe(false);
    expect(toCostDraft({ ...form, liters: "40,5" }, "pt-BR", context, units)).toMatchObject({ ok: true, value: { liters: 40.5 } });
    expect(toCostDraft({ ...form, odometer: "53400" }, "pt-BR", context, units)).toMatchObject({ ok: true, value: { km: 53_400 } });
  });

  it("needs litres above zero when typed", () => {
    for (const typed of ["0", "-5", "cheio"]) {
      expect(toCostDraft({ ...form, liters: " " + typed }, "pt-BR", context, units)).toEqual({
        ok: false,
        error: { key: "costs.errors.badLiters", values: { typed } },
      });
    }
  });

  it("checks the odometer like any other reading of the car", () => {
    expect(toCostDraft({ ...form, odometer: "12x" }, "pt-BR", context, units)).toEqual({
      ok: false,
      error: { key: "mileage.errors.badKm", values: { typed: "12x" } },
    });
    expect(toCostDraft({ ...form, odometer: "52900" }, "pt-BR", context, units)).toEqual({
      ok: false,
      error: { key: "mileage.errors.backwards", values: { date: "day 2026-11-20", distance: "53000 km" } },
    });
    expect(toCostDraft({ ...form, date: "2026-11-27", odometer: "53400" }, "pt-BR", context, units)).toEqual({
      ok: false,
      error: { key: "mileage.errors.future" },
    });
    // without an odometer, a cost can be dated ahead
    expect(toCostDraft({ ...form, date: "2026-11-27", liters: "40" }, "pt-BR", context, units).ok).toBe(true);
  });

  it("leaves both out of a cost that isn't a fill-up, whatever the fields still hold", () => {
    const typed = { ...form, liters: "cheio", odometer: "1" };
    expect(toCostDraft({ ...typed, type: "wash" }, "pt-BR", context, units)).toEqual({
      ok: true,
      value: { type: "wash", amount: 250, date: "2026-11-25", note: "" },
    });
    expect(toCostDraft({ ...typed, repeat: "recurring" }, "pt-BR", context, units)).toEqual({
      ok: true,
      value: { type: "fuel", amount: 250, date: "2026-11-25", note: "" },
    });
    expect(toRecurringDraft({ ...typed, repeat: "recurring" }, "pt-BR")).toEqual({
      ok: true,
      value: { type: "fuel", amount: 250, months: [11], start: "2026-11-25", note: "" },
    });
  });

  describe("being edited", () => {
    // 40 L and 52,600 km as a screen in gallons and miles shows them, rounded
    const shown = { liters: "10,567", odometer: "32685" };
    const editing = initialCostForm({ carId: 1, cost: fillUp, today, locale: "pt-BR", fuel: shown });
    const imperial: FuelUnits = {
      ...units,
      parseDistance: (typed) => Number(typed) * 1.609344,
      parseVolume: (typed) => Number(typed.replace(",", ".")) * 3.785411784,
    };

    it("keeps the stored litres and odometer exactly while their texts are left as they were", () => {
      expect(toCostDraft(editing, "pt-BR", fuelContext(fillUp, shown, readings, today), imperial)).toEqual({
        ok: true,
        value: { type: "fuel", amount: 250, date: "2026-11-10", note: "", liters: 40, km: 52_600 },
      });
      const retyped = toCostDraft({ ...editing, liters: "11" }, "pt-BR", fuelContext(fillUp, shown, readings, today), imperial);
      expect(retyped).toMatchObject({ ok: true, value: { liters: 11 * 3.785411784, km: 52_600 } });
    });

    it("does not count its own reading against it", () => {
      const moved = { ...editing, date: "2026-11-15", odometer: "52900" };
      expect(toCostDraft(moved, "pt-BR", fuelContext(fillUp, shown, readings, today), units)).toMatchObject({
        ok: true,
        value: { date: "2026-11-15", km: 52_900 },
      });
      // a new cost typed the same way is checked against every reading, that one included
      expect(toCostDraft({ ...moved, odometer: "52500" }, "pt-BR", context, units)).toMatchObject({
        ok: false,
        error: { key: "mileage.errors.backwards" },
      });
    });

    it("is checked against the other car's readings once moved there", () => {
      const otherCar = [{ id: 8, carId: 2, date: "2026-11-01", km: 90_000, createdAt: 0 }];
      expect(toCostDraft({ ...editing, carId: 2 }, "pt-BR", fuelContext(fillUp, shown, otherCar, today), units)).toEqual({
        ok: false,
        error: { key: "mileage.errors.backwards", values: { date: "day 2026-11-01", distance: "90000 km" } },
      });
    });
  });

  it("works out the price of a litre once the amount and the litres can be read", () => {
    expect(pricePerLiter({ ...form, liters: "40" }, "pt-BR", units)).toBe(6.25);
    expect(pricePerLiter(form, "pt-BR", units)).toBeUndefined();
    expect(pricePerLiter({ ...form, liters: "0" }, "pt-BR", units)).toBeUndefined();
    expect(pricePerLiter({ ...form, amount: "", liters: "40" }, "pt-BR", units)).toBeUndefined();
    expect(pricePerLiter({ ...form, type: "wash", liters: "40" }, "pt-BR", units)).toBeUndefined();
  });
});

describe("a recurring cost from the form", () => {
  const form = fresh({
    type: "insurance",
    amount: "900,50",
    date: "2026-02-10",
    repeat: "recurring",
    months: [2, 5, 8, 11],
    note: "Porto",
  });

  it("goes on while it has no end", () => {
    expect(toRecurringDraft(form, "pt-BR")).toEqual({
      ok: true,
      value: { type: "insurance", amount: 900.5, months: [2, 5, 8, 11], start: "2026-02-10", note: "Porto" },
    });
  });

  it("keeps an end on or after the first payment", () => {
    expect(toRecurringDraft({ ...form, end: "2026-02-10" }, "pt-BR")).toMatchObject({ ok: true, value: { end: "2026-02-10" } });
    expect(toRecurringDraft({ ...form, end: "2026-02-09" }, "pt-BR")).toEqual({ ok: false, error: { key: "costs.errors.endBeforeStart" } });
    expect(toRecurringDraft({ ...form, end: "26-02-09" }, "pt-BR")).toEqual({ ok: false, error: { key: "costs.errors.badEnd" } });
  });

  it("needs an amount and the first payment's date", () => {
    expect(toRecurringDraft({ ...form, amount: "" }, "pt-BR")).toEqual({ ok: false, error: { key: "costs.errors.needAmount" } });
    expect(toRecurringDraft({ ...form, date: "" }, "pt-BR")).toEqual({ ok: false, error: { key: "costs.errors.badStart" } });
  });
});

describe("one payment of a recurring cost", () => {
  it("starts with what the schedule says, its note too, when nothing was stored for it", () => {
    expect(initialPaymentForm(insurance, "2026-05-10", undefined, "pt-BR")).toEqual({ amount: "900,5", date: "2026-05-10", note: "Porto" });
  });

  it("starts with what was stored for it, its own note included", () => {
    expect(initialPaymentForm(insurance, "2026-05-10", payment(), "pt-BR")).toEqual({
      amount: "950",
      date: "2026-05-12",
      note: "com juros",
    });
  });

  it("starts with the schedule again when it was marked as not made", () => {
    const skipped = payment({ amount: 0, date: "2026-05-10", note: "", skipped: true });
    expect(initialPaymentForm(insurance, "2026-05-10", skipped, "pt-BR")).toEqual({ amount: "900,5", date: "2026-05-10", note: "Porto" });
  });

  it("becomes a payment made, or what to fix", () => {
    expect(toPayment({ amount: "950", date: "2026-05-12", note: " com juros " }, "pt-BR")).toEqual({
      ok: true,
      value: { amount: 950, date: "2026-05-12", note: "com juros" },
    });
    expect(toPayment({ amount: "", date: "2026-05-12", note: "" }, "pt-BR")).toEqual({
      ok: false,
      error: { key: "costs.errors.needAmount" },
    });
    expect(toPayment({ amount: "950", date: "", note: "" }, "pt-BR")).toEqual({ ok: false, error: { key: "costs.errors.badDate" } });
  });
});
