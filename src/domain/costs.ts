// Running costs: what a car costs besides its modifications (fuel, insurance,
// IPVA, licensing…), paid once or on a schedule through the year.
import { addToMonth, dayInMonth } from "./dates";

/** How an edit of a recurring cost applies: from today on (what was due keeps its old values), or to past payments too (to fix a mistake). */
export type EditScope = "fromToday" | "all";

/** What happened to one due payment of a recurring cost: paid (maybe another amount or day), or not paid. */
export type Settlement = { amount: number; date: string; note: string } | "skipped";

/** The kinds of running cost, each with its own name and icon on screen. */
export const COST_TYPES = ["fuel", "insurance", "tax", "licensing", "maintenance", "parking", "wash", "fines", "other"] as const;
export type CostType = (typeof COST_TYPES)[number];

export function isCostType(value: unknown): value is CostType {
  return COST_TYPES.some((type) => type === value);
}

/**
 * A payment. Either one-off (a tank of fuel, a wash), or one of a recurring
 * cost's payments that the person changed or marked as not made: then it says
 * which recurring cost and the day that payment was due.
 */
export interface Cost {
  id: number;
  carId: number;
  type: CostType;
  amount: number;
  /** The day it was paid. */
  date: string;
  /** Anything worth remembering: the station, the policy, "2nd of 4". */
  note: string;
  /** For fuel: how much went in, in litres. */
  liters?: number;
  /** For fuel: what the odometer showed, in kilometres; it is also kept as one of the car's readings. */
  km?: number;
  /** For a payment of a recurring cost: which one… */
  recurringId?: number;
  /** …and the day that payment was due (it can be paid on another day). */
  due?: string;
  /** A due payment of a recurring cost that was not made; it counts for nothing. */
  skipped?: boolean;
  createdAt: number;
}

export type CostDraft = Omit<Cost, "id" | "carId" | "createdAt">;

/**
 * A cost paid on a schedule: in the chosen months of every year, on the day of
 * the month of its first payment. Each payment counts on its day by itself,
 * for what the schedule says, unless a stored payment (a `Cost` with this
 * `recurringId` and `due`) says otherwise.
 */
export interface Recurring {
  id: number;
  carId: number;
  type: CostType;
  /** What each payment is expected to be. */
  amount: number;
  /** The months of the year it is paid in, 1 to 12. */
  months: number[];
  /** The day of the first payment; the later ones fall on the same day of their month (or its last day). */
  start: string;
  /** No payments after this day; absent while it goes on. */
  end?: string;
  /**
   * Payments due before this day don't count by themselves: set when an edit
   * left the past as it was, whose payments were stored then with the old values.
   */
  since?: string;
  note: string;
  createdAt: number;
}

export type RecurringDraft = Omit<Recurring, "id" | "carId" | "createdAt">;

/** The days a recurring cost falls due from `from` to `to`, both included, oldest first. */
export function dueDays(recurring: Pick<Recurring, "months" | "start" | "end" | "since">, from: string, to: string): string[] {
  let first = recurring.start > from ? recurring.start : from;
  if (recurring.since !== undefined && recurring.since > first) first = recurring.since;
  const last = recurring.end !== undefined && recurring.end < to ? recurring.end : to;
  const day = Number(recurring.start.slice(8, 10));
  const days: string[] = [];
  for (let month = first.slice(0, 7); month <= last.slice(0, 7); month = addToMonth(month, 1)) {
    if (!recurring.months.includes(Number(month.slice(5, 7)))) continue;
    const due = dayInMonth(month, day);
    if (due >= first && due <= last) days.push(due);
  }
  return days;
}

/** The days a recurring cost already fell due, up to `today`: what an edit may rewrite. */
export function pastDueDays(recurring: Pick<Recurring, "months" | "start" | "end" | "since">, today: string): string[] {
  return dueDays(recurring, recurring.start, today);
}

/** A payment of a recurring cost that nobody changed: it counts on its day, for the scheduled amount. */
export interface DuePayment {
  recurring: Recurring;
  due: string;
}

/**
 * The payments of the recurring costs due from `from` to `to` that no stored
 * payment stands in for (paid some other way, or marked as not made).
 */
export function duePayments(recurring: readonly Recurring[], stored: readonly Cost[], from: string, to: string): DuePayment[] {
  const handled = new Set(
    stored.flatMap((cost) => (cost.recurringId !== undefined && cost.due ? [cost.recurringId + "@" + cost.due] : [])),
  );
  return recurring.flatMap((each) =>
    dueDays(each, from, to)
      .filter((due) => !handled.has(each.id + "@" + due))
      .map((due) => ({ recurring: each, due })),
  );
}

/** The months a schedule of that shape pays in, counted from the first payment's month: every month, every three, or once a year. */
export function monthsEvery(step: 1 | 3 | 6 | 12, startMonth: number): number[] {
  const months: number[] = [];
  for (let i = 0; i < 12; i += step) months.push(((startMonth - 1 + i) % 12) + 1);
  return months.sort((a, b) => a - b);
}
