import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { duePayments, type RecurringDraft } from "@/domain/costs";
import { deleteCar, saveCar } from "./cars";
import { deleteCost, deleteRecurring, endRecurring, saveCost, saveRecurring, settleDue } from "./costs";
import { GarageDB } from "./db";
import { saveReading, saveService } from "./mileage";

let n = 0;
const fresh = () => new GarageDB("costs-test-" + n++);
const car = { name: "Daily", make: "Honda", model: "Civic", year: 1999, notes: "" };
const fuel = { type: "fuel" as const, amount: 250, date: "2026-11-20", note: "Shell" };
// insurance paid in 4 instalments a year, on the 10th
const insurance: RecurringDraft = { type: "insurance", amount: 500, months: [1, 4, 7, 10], start: "2026-01-10", note: "Porto" };
const today = "2026-08-01";
/** What storage adds to every record (see stamps.test.ts). */
const STAMP = { uid: expect.any(String), updatedAt: expect.any(Number) };

/** What a car's recurring costs still count by themselves from `from` to `to`: the due day and amount of each. */
const counting = async (d: GarageDB, from: string, to: string) =>
  duePayments(await d.recurring.toArray(), await d.costs.toArray(), from, to).map(({ recurring, due }) => [due, recurring.amount]);
/** The readings in the order they were logged, without what the storage adds. */
const readings = async (d: GarageDB) =>
  (await d.readings.orderBy("id").toArray()).map(({ carId, date, km, modId, serviceId, costId }) => ({
    carId,
    date,
    km,
    modId,
    serviceId,
    costId,
  }));
const stored = async (d: GarageDB) =>
  (await d.costs.orderBy("id").toArray()).map(({ date, amount, due, skipped }) => ({ date, amount, due, skipped }));

describe("running costs storage", () => {
  it("adds, edits and deletes a payment", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveCost(carId, undefined, fuel, d);
    const added = (await d.costs.get(id))!;
    expect(added).toMatchObject({ ...fuel, carId });
    await saveCost(carId, id, { ...fuel, amount: 260, note: "" }, d);
    expect(await d.costs.get(id)).toEqual({ ...fuel, amount: 260, note: "", id, carId, createdAt: added.createdAt, ...STAMP });
    await deleteCost(id, d);
    expect(await d.costs.count()).toBe(0);
    await saveCost(carId, id, fuel, d); // deleted meanwhile: nothing comes back
    expect(await d.costs.count()).toBe(0);
  });

  it("keeps a fuel cost's odometer as one of the car's readings", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveCost(carId, undefined, { ...fuel, liters: 40, km: 52_300 }, d);
    expect(await d.costs.get(id)).toMatchObject({ ...fuel, liters: 40, km: 52_300 });
    const [reading] = await readings(d);
    expect(reading).toEqual({ carId, costId: id, date: fuel.date, km: 52_300 });
    // saving it again changes that reading instead of adding another
    await saveCost(carId, id, { ...fuel, date: "2026-11-21", liters: 41, km: 52_350 }, d);
    expect(await readings(d)).toEqual([{ carId, costId: id, date: "2026-11-21", km: 52_350 }]);
  });

  it("a cost without an odometer has no reading, and loses the one it had", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveCost(carId, undefined, { ...fuel, liters: 40 }, d);
    expect(await readings(d)).toEqual([]);
    await saveCost(carId, id, { ...fuel, liters: 40, km: 52_300 }, d);
    expect(await d.readings.count()).toBe(1);
    await saveCost(carId, id, { ...fuel, type: "wash" }, d); // no longer fuel: the form leaves both out
    expect(await readings(d)).toEqual([]);
    const saved = (await d.costs.get(id))!;
    expect(saved).not.toHaveProperty("km");
    expect(saved).not.toHaveProperty("liters");
  });

  it("moves the reading with a cost moved to another car", async () => {
    const d = fresh();
    const a = await saveCar(undefined, car, d);
    const b = await saveCar(undefined, { ...car, name: "Other" }, d);
    const id = await saveCost(a, undefined, { ...fuel, km: 52_300 }, d);
    await saveCost(b, id, { ...fuel, km: 8_000 }, d);
    expect(await readings(d)).toEqual([{ carId: b, costId: id, date: fuel.date, km: 8_000 }]);
  });

  it("deleting a cost removes its reading and no other", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    await saveReading(carId, undefined, { date: "2026-11-01", km: 52_000 }, d);
    const serviceId = await saveService(carId, undefined, { date: "2026-11-10", km: 52_100, notes: "" }, d);
    const kept = await saveCost(carId, undefined, { ...fuel, date: "2026-11-15", km: 52_200 }, d);
    const id = await saveCost(carId, undefined, { ...fuel, km: 52_300 }, d);
    await deleteCost(id, d);
    expect(await readings(d)).toEqual([
      { carId, date: "2026-11-01", km: 52_000 },
      { carId, serviceId, date: "2026-11-10", km: 52_100 },
      { carId, costId: kept, date: "2026-11-15", km: 52_200 },
    ]);
    // a cost and a service with the same id keep their own readings
    expect(serviceId).toBe(kept);
    await saveCost(carId, kept, { ...fuel, date: "2026-11-15" }, d);
    expect((await readings(d)).map(({ km }) => km)).toEqual([52_000, 52_100]);
  });

  it("saving a cost deleted meanwhile leaves no reading behind", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveCost(carId, undefined, fuel, d);
    await deleteCost(id, d);
    await saveCost(carId, id, { ...fuel, km: 52_300 }, d);
    expect(await d.costs.count()).toBe(0);
    expect(await d.readings.count()).toBe(0);
  });

  it("adds a recurring cost whose payments count by themselves", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveRecurring(carId, undefined, insurance, today, "fromToday", d);
    expect(await d.recurring.get(id)).toMatchObject({ ...insurance, carId });
    expect(await d.costs.count()).toBe(0);
    expect(await counting(d, "2026-01-01", "2026-12-31")).toEqual([
      ["2026-01-10", 500],
      ["2026-04-10", 500],
      ["2026-07-10", 500],
      ["2026-10-10", 500],
    ]);
  });

  it("changing the amount keeps the payments already made at the old one", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveRecurring(carId, undefined, insurance, today, "fromToday", d);
    await settleDue((await d.recurring.get(id))!, "2026-04-10", { amount: 520, date: "2026-04-12", note: "late" }, d);
    await saveRecurring(carId, id, { ...insurance, amount: 600, note: "Porto, new policy" }, today, "fromToday", d);
    expect(await stored(d)).toEqual([
      { date: "2026-04-12", amount: 520, due: "2026-04-10", skipped: undefined }, // what was paid stays as it was
      { date: "2026-01-10", amount: 500, due: "2026-01-10", skipped: undefined },
      { date: "2026-07-10", amount: 500, due: "2026-07-10", skipped: undefined },
    ]);
    expect(
      await d.costs
        .where("recurringId")
        .equals(id)
        .filter((cost) => cost.type !== "insurance")
        .count(),
    ).toBe(0);
    // the frozen ones keep the old note too (the insurer, say)
    expect((await d.costs.orderBy("id").toArray()).map(({ note }) => note)).toEqual(["late", "Porto", "Porto"]);
    expect(await counting(d, "2026-01-01", "2027-01-31")).toEqual([
      ["2026-10-10", 600],
      ["2027-01-10", 600],
    ]);
    expect(await d.recurring.get(id)).toMatchObject({ amount: 600, carId });
    // saving again freezes nothing twice
    await saveRecurring(carId, id, { ...insurance, amount: 650 }, today, "fromToday", d);
    expect(await d.costs.count()).toBe(3);
  });

  it("an edit from today keeps the past when the day and amount change", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const monthly: RecurringDraft = {
      type: "parking",
      amount: 100,
      months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      start: "2026-01-10",
      note: "",
    };
    const id = await saveRecurring(carId, undefined, monthly, "2026-11-26", "fromToday", d);
    await saveRecurring(carId, id, { ...monthly, amount: 120, start: "2026-01-05" }, "2026-11-26", "fromToday", d);
    expect(await d.costs.count()).toBe(11);
    expect(await d.costs.filter((cost) => cost.amount !== 100).count()).toBe(0);
    expect((await d.recurring.get(id))?.since).toBe("2026-12-01"); // November was paid on the 10th
    expect(await counting(d, "2026-01-01", "2027-01-31")).toEqual([
      ["2026-12-05", 120],
      ["2027-01-05", 120],
    ]);
    // an edit for all payments after that does not bring the past back
    await saveRecurring(carId, id, { ...monthly, amount: 130, start: "2026-01-05" }, "2026-11-30", "all", d);
    expect(await d.costs.count()).toBe(11);
    expect((await d.recurring.get(id))?.since).toBe("2026-12-01"); // November was paid on the 10th
    expect(await counting(d, "2026-01-01", "2027-01-31")).toEqual([
      ["2026-12-05", 130],
      ["2027-01-05", 130],
    ]);
  });

  it("an edit from today to a later day does not pay this month twice", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const monthly: RecurringDraft = {
      type: "parking",
      amount: 100,
      months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      start: "2026-01-10",
      note: "",
    };
    const id = await saveRecurring(carId, undefined, monthly, "2026-11-26", "fromToday", d);
    await saveRecurring(carId, id, { ...monthly, start: "2026-01-30" }, "2026-11-26", "fromToday", d);
    expect(await d.costs.count()).toBe(11); // November's included
    expect((await d.recurring.get(id))?.since).toBe("2026-12-01");
    expect((await counting(d, "2026-01-01", "2027-01-31")).map(([due]) => due)).toEqual(["2026-12-30", "2027-01-30"]);
  });

  it("an edit from today takes along the payments settled ahead of time", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveRecurring(carId, undefined, insurance, today, "fromToday", d);
    const schedule = await d.recurring.get(id);
    if (!schedule) throw new Error("not saved");
    // October paid early, January marked as not paid
    await settleDue(schedule, "2026-10-10", { amount: 480, date: "2026-07-30", note: "adiantado" }, d);
    await settleDue(schedule, "2027-01-10", "skipped", d);
    await saveRecurring(carId, id, { ...insurance, start: "2026-01-20", amount: 600 }, today, "fromToday", d);
    const ahead = (await d.costs.where("recurringId").equals(id).toArray()).filter((cost) => cost.due && cost.due > today);
    expect(ahead.map(({ due, amount, skipped }) => [due, amount, skipped])).toEqual([
      ["2026-10-20", 480, undefined],
      ["2027-01-20", 0, true],
    ]);
    // nothing counts twice: October and January are settled, April on goes on at 600
    expect(await counting(d, today, "2027-04-30")).toEqual([["2027-04-20", 600]]);
  });

  it("an edit from today from quarterly to monthly keeps what the past cost", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveRecurring(carId, undefined, { ...insurance, amount: 100 }, today, "fromToday", d);
    await saveRecurring(carId, id, { ...insurance, amount: 100, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }, today, "fromToday", d);
    const past = [
      ...(await d.costs.toArray()).map(({ amount }) => amount),
      ...(await counting(d, "2026-01-01", today)).map(([, amount]) => amount),
    ];
    expect(past).toEqual([100, 100, 100]);
    // August had no payment before: its new one counts
    expect((await counting(d, "2026-01-01", "2026-12-31")).map(([due]) => due)).toEqual([
      "2026-08-10",
      "2026-09-10",
      "2026-10-10",
      "2026-11-10",
      "2026-12-10",
    ]);
  });

  it("an edit for all payments changes the past ones too; stored ones move to the new due day of their month", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveRecurring(carId, undefined, insurance, today, "fromToday", d);
    const recurring = (await d.recurring.get(id))!;
    await settleDue(recurring, "2026-04-10", "skipped", d);
    await settleDue(recurring, "2026-07-10", { amount: 480, date: "2026-07-12", note: "" }, d);
    // now on the 5th, and no longer in July
    await saveRecurring(carId, id, { ...insurance, amount: 600, start: "2026-01-05", months: [1, 4, 10] }, today, "all", d);
    expect(await d.recurring.get(id)).not.toHaveProperty("since");
    expect(await stored(d)).toEqual([
      { date: "2026-04-05", amount: 0, due: "2026-04-05", skipped: true }, // still skips April's payment
      { date: "2026-07-12", amount: 480, due: "2026-07-10", skipped: undefined }, // no July payment now: stays a payment of its own
    ]);
    expect(await counting(d, "2026-01-01", "2026-12-31")).toEqual([
      ["2026-01-05", 600],
      ["2026-10-05", 600],
    ]);
  });

  it("stops a recurring cost from today, keeping what it already counted", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveRecurring(carId, undefined, insurance, today, "fromToday", d);
    await endRecurring(id, today, d);
    expect((await d.recurring.get(id))?.end).toBe(today);
    expect(await d.costs.count()).toBe(0);
    const counted = [
      ["2026-01-10", 500],
      ["2026-04-10", 500],
      ["2026-07-10", 500],
    ];
    expect(await counting(d, "2026-01-01", "2027-12-31")).toEqual(counted);
    // stopping it again later does not bring it back
    await endRecurring(id, "2026-12-01", d);
    expect((await d.recurring.get(id))?.end).toBe(today);
    expect(await counting(d, "2026-01-01", "2027-12-31")).toEqual(counted);
  });

  it("editing an ended recurring cost freezes only up to its end, and can take the end away", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveRecurring(carId, undefined, { ...insurance, end: "2026-03-31" }, today, "fromToday", d);
    await saveRecurring(carId, id, insurance, today, "fromToday", d);
    expect((await stored(d)).map(({ due }) => due)).toEqual(["2026-01-10"]);
    expect(await d.recurring.get(id)).not.toHaveProperty("end");
  });

  it("deleting a recurring cost removes its payments and nothing else", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveRecurring(carId, undefined, insurance, today, "fromToday", d);
    const tax: RecurringDraft = { ...insurance, type: "tax", months: [3] };
    const other = await saveRecurring(carId, undefined, tax, today, "fromToday", d);
    await saveCost(carId, undefined, fuel, d);
    // editing them stores their past payments
    await saveRecurring(carId, id, insurance, today, "fromToday", d);
    await saveRecurring(carId, other, tax, today, "fromToday", d);
    await deleteRecurring(id, d);
    expect((await d.recurring.toArray()).map((each) => each.id)).toEqual([other]);
    expect((await d.costs.toArray()).map(({ type }) => type).sort()).toEqual(["fuel", "tax"]);
  });

  it("settles a due payment as paid or skipped, replacing an earlier settlement", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const recurring = (await d.recurring.get(await saveRecurring(carId, undefined, insurance, today, "fromToday", d)))!;
    const id = await settleDue(recurring, "2026-07-10", "skipped", d);
    expect(await d.costs.get(id)).toMatchObject({ carId, type: "insurance", amount: 0, date: "2026-07-10", note: "", skipped: true });
    expect(await settleDue(recurring, "2026-07-10", { amount: 480, date: "2026-07-15", note: "discount" }, d)).toBe(id);
    expect(await d.costs.count()).toBe(1);
    const paid = (await d.costs.get(id))!;
    expect(paid).toMatchObject({ amount: 480, date: "2026-07-15", note: "discount", recurringId: recurring.id, due: "2026-07-10" });
    expect(paid).not.toHaveProperty("skipped");
    expect(await counting(d, "2026-07-01", "2026-07-31")).toEqual([]);
  });

  it("deleting a car removes its running costs, not the other car's", async () => {
    const d = fresh();
    const a = await saveCar(undefined, car, d);
    const b = await saveCar(undefined, { ...car, name: "Other" }, d);
    for (const carId of [a, b]) {
      await saveCost(carId, undefined, fuel, d);
      const id = await saveRecurring(carId, undefined, insurance, today, "fromToday", d);
      await saveRecurring(carId, id, insurance, today, "fromToday", d); // stores its 3 past payments
    }
    await saveCost(a, undefined, { ...fuel, km: 52_300 }, d);
    await saveCost(b, undefined, { ...fuel, km: 8_000 }, d);
    await deleteCar(a, d);
    expect((await d.readings.toArray()).map(({ carId, km }) => ({ carId, km }))).toEqual([{ carId: b, km: 8_000 }]);
    expect((await d.recurring.toArray()).map(({ carId }) => carId)).toEqual([b]);
    expect(new Set((await d.costs.toArray()).map(({ carId }) => carId))).toEqual(new Set([b]));
    expect(await d.costs.count()).toBe(5);
  });
});
