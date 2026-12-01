// What the list of recurring costs shows about each one, as plain data.
import { duePayments, type Cost, type Recurring } from "@/domain/costs";

/** The day a recurring cost stopped, once that day has come; undefined while it goes on. */
export function endedOn(recurring: Pick<Recurring, "end">, today: string): string | undefined {
  return recurring.end !== undefined && recurring.end <= today ? recurring.end : undefined;
}

/** Its next payment from today on (today included) that nobody marked as paid or not made; undefined when none is due within a year. */
export function nextDue(recurring: Recurring, stored: readonly Cost[], today: string): string | undefined {
  const inAYear = String(Number(today.slice(0, 4)) + 1) + today.slice(4);
  const [next] = duePayments([recurring], stored, today, inAYear);
  return next ? next.due : undefined;
}

export interface RecurringRow {
  recurring: Recurring;
  endedOn?: string;
  next?: string;
}

/** The rows in order: the running ones by their next payment (those with none last), then the ended ones, the latest ended first. */
export function recurringRows(list: readonly Recurring[], stored: readonly Cost[], today: string): RecurringRow[] {
  const rows = list.map((recurring): RecurringRow => {
    const ended = endedOn(recurring, today);
    return ended ? { recurring, endedOn: ended } : { recurring, next: nextDue(recurring, stored, today) };
  });
  return rows.sort((a, b) => {
    if (a.endedOn && b.endedOn) return b.endedOn.localeCompare(a.endedOn);
    if (a.endedOn || b.endedOn) return a.endedOn ? 1 : -1;
    if (a.next && b.next) return a.next.localeCompare(b.next);
    return Number(!a.next) - Number(!b.next);
  });
}
