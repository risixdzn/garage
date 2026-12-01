import { useLiveQuery } from "dexie-react-hooks";
import {
  dueDays,
  duePayments,
  pastDueDays,
  type Cost,
  type CostDraft,
  type EditScope,
  type Recurring,
  type RecurringDraft,
  type Settlement,
} from "@/domain/costs";
import { addDays, addToMonth } from "@/domain/dates";
import { db } from "./db";
import { setLinkedReading } from "./mileage";

/**
 * Adds a payment to the car, or replaces an existing one's details when `id`
 * is given (a field left out of `draft` is removed). Its odometer, if given,
 * also counts as a reading of the car, on the payment's day; without one, a
 * reading it had goes away. Returns its id. Editing a payment that has been
 * deleted in the meantime changes nothing.
 */
export function saveCost(carId: number, id: number | undefined, draft: CostDraft, d = db): Promise<number> {
  return d.transaction("rw", d.costs, d.readings, d.deleted, async () => {
    let costId = id;
    if (costId === undefined) costId = await d.costs.add({ ...draft, carId, createdAt: Date.now() });
    else {
      const existing = await d.costs.get(costId);
      if (!existing) return costId; // no reading to orphan
      await d.costs.put({ ...draft, id: costId, carId, createdAt: existing.createdAt });
    }
    const reading = draft.km === undefined ? null : { date: draft.date, km: draft.km };
    await setLinkedReading(carId, { costId }, reading, d);
    return costId;
  });
}

/** Deletes a payment and the reading logged with it. */
export function deleteCost(id: number, d = db): Promise<void> {
  return d.transaction("rw", d.costs, d.readings, d.deleted, async () => {
    await d.readings.where("costId").equals(id).delete();
    await d.costs.delete(id);
  });
}

/**
 * Stores every payment of the recurring cost due up to `today` that has no
 * stored payment yet, for what its schedule says now, so that changing the
 * schedule leaves the payments already made as they were.
 */
async function freezePast(recurring: Recurring, today: string, d: typeof db): Promise<void> {
  const stored = await d.costs.where("recurringId").equals(recurring.id).toArray();
  const now = Date.now();
  const { carId, type, amount, note, id: recurringId } = recurring;
  await d.costs.bulkAdd(
    duePayments([recurring], stored, recurring.start, today).map(({ due }) => ({
      carId,
      type,
      amount,
      date: due,
      note,
      recurringId,
      due,
      createdAt: now,
      // nobody entered these: a payment the person settles, here or on another device, is always the newer one
      updatedAt: recurring.createdAt,
    })),
  );
}

/**
 * Moves the stored payments of a recurring cost whose schedule changed to the
 * new schedule's due day of the same month, so that they keep standing in for
 * that month's payment. A payment keeps the day it was paid; a skipped one
 * moves with its due day. One without a new due day in its month stays as it is.
 */
async function moveStoredDues(
  recurringId: number,
  schedule: Pick<Recurring, "months" | "start" | "end" | "since">,
  d: typeof db,
  after = "",
): Promise<void> {
  for (const cost of await d.costs.where("recurringId").equals(recurringId).toArray()) {
    if (cost.due === undefined || cost.due <= after) continue;
    const month = cost.due.slice(0, 7);
    const [due] = dueDays(schedule, month + "-01", month + "-31");
    if (due === undefined || due === cost.due) continue;
    await d.costs.update(cost.id, cost.skipped ? { due, date: due } : { due });
  }
}

/**
 * The first day a schedule edited "from today" counts by itself: tomorrow, but
 * not in a month the old schedule already paid in.
 */
function takesOverOn(old: Recurring, today: string): string {
  const tomorrow = addDays(today, 1);
  const paid = pastDueDays(old, today);
  if (paid.length === 0) return tomorrow;
  const nextMonth = addToMonth(paid[paid.length - 1].slice(0, 7), 1) + "-01";
  return nextMonth > tomorrow ? nextMonth : tomorrow;
}

/**
 * Adds a recurring cost to the car, or replaces an existing one's details when
 * `id` is given (an `end` left out of `draft` is removed; `since` is not the
 * form's to set). With "fromToday", its payments due up to `today` are stored
 * as the old details said and the new ones count from tomorrow (or from the
 * month after the old one's last payment, if later); with "all",
 * the new details also count for the past, and stored payments move to the new
 * due day of their month. Returns its id.
 */
export function saveRecurring(
  carId: number,
  id: number | undefined,
  draft: RecurringDraft,
  today: string,
  scope: EditScope,
  d = db,
): Promise<number> {
  return d.transaction("rw", d.recurring, d.costs, async () => {
    if (id === undefined) return d.recurring.add({ ...draft, carId, createdAt: Date.now() });
    const existing = await d.recurring.get(id);
    if (!existing) return id;
    // "fromToday": the old schedule's past is stored, and the new one counts from when it takes over;
    // "all": the new one counts from where the old one did
    const since = scope === "fromToday" ? takesOverOn(existing, today) : existing.since;
    const updated = { ...draft, id, carId, createdAt: existing.createdAt, ...(since === undefined ? {} : { since }) };
    // payments settled ahead of time (paid early, or marked not paid) go with the new schedule either way
    if (scope === "fromToday") {
      await freezePast(existing, today, d);
      await moveStoredDues(id, updated, d, today);
    } else await moveStoredDues(id, updated, d);
    await d.recurring.put(updated);
    return id;
  });
}

/** Stops a recurring cost: `today` is its last payment day (one that ended earlier stays as it was). */
export function endRecurring(id: number, today: string, d = db): Promise<void> {
  return d.transaction("rw", d.recurring, async () => {
    const existing = await d.recurring.get(id);
    if (!existing) return;
    if (existing.end === undefined || existing.end > today) await d.recurring.update(id, { end: today });
  });
}

/** Deletes a recurring cost together with all its stored payments. */
export function deleteRecurring(id: number, d = db): Promise<void> {
  return d.transaction("rw", d.recurring, d.costs, d.deleted, async () => {
    await d.costs.where("recurringId").equals(id).delete();
    await d.recurring.delete(id);
  });
}

/**
 * Stores how the payment of `recurring` due on `due` went, in place of what
 * its schedule says; settling the same payment again replaces it. Returns the
 * stored payment's id.
 */
export function settleDue(recurring: Recurring, due: string, settlement: Settlement, d = db): Promise<number> {
  return d.transaction("rw", d.costs, async () => {
    const existing = await d.costs
      .where("recurringId")
      .equals(recurring.id)
      .filter((cost) => cost.due === due)
      .first();
    const payment = settlement === "skipped" ? { amount: 0, date: due, note: "", skipped: true } : settlement;
    const cost = { ...payment, carId: recurring.carId, type: recurring.type, recurringId: recurring.id, due };
    if (!existing) return d.costs.add({ ...cost, createdAt: Date.now() });
    await d.costs.put({ ...cost, id: existing.id, createdAt: existing.createdAt });
    return existing.id;
  });
}

/** Every payment of every car, in no particular order; undefined while loading. */
export function useAllCosts(): Cost[] | undefined {
  return useLiveQuery(() => db.costs.toArray(), []);
}

/** One car's payments, in no particular order; undefined while loading. */
export function useCarCosts(carId: number): Cost[] | undefined {
  return useLiveQuery(() => db.costs.where("carId").equals(carId).toArray(), [carId]);
}

/** Every recurring cost of every car, in no particular order; undefined while loading. */
export function useAllRecurring(): Recurring[] | undefined {
  return useLiveQuery(() => db.recurring.toArray(), []);
}
