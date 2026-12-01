// The mileage forms as plain data: how typed text becomes a reading, a service
// or an interval, and what to fix first. No React and no storage here.
import { isDay } from "@/domain/dates";
import { conflictingReading, type Reading, type ReadingDraft, type ServiceDraft, type ServiceInterval } from "@/domain/mileage";
import { problem, type Problem } from "@/i18n/problem";
import { fail, ok, type Result } from "@/lib/result";

/** How the screen writes and reads days and distances, so messages and numbers match what the person sees. */
export interface Units {
  day: (day: string) => string;
  distance: (km: number) => string;
  /** A typed distance in the chosen unit, as kilometres; undefined if it isn't a number. */
  parseDistance: (typed: string) => number | undefined;
}

/** No car gets this far: a bigger odometer is a slip of the thumb. */
const MAX_ODOMETER_KM = 10_000_000;

/** What a typed odometer is checked against. */
export interface ReadingContext {
  /** The car's readings; the one being edited (`editingId`) does not count against itself. */
  readings: Pick<Reading, "id" | "date" | "km">[];
  editingId?: number;
  /** No reading can be dated after today. */
  today: string;
  /**
   * The stored value and the text the field started with. If the text is left as
   * it was, the stored value is kept exactly (the field shows it rounded).
   */
  original?: { text: string; km: number };
}

/** A reading from a typed odometer on `date`. */
export function checkOdometer(typed: string, date: string, context: ReadingContext, units: Units): Result<ReadingDraft, Problem> {
  const text = typed.trim();
  if (!text) return fail(problem("mileage.errors.needKm"));
  if (!isDay(date)) return fail(problem("mileage.errors.needDate"));
  if (date > context.today) return fail(problem("mileage.errors.future"));
  const unchanged = context.original && text === context.original.text.trim();
  const km = unchanged ? context.original?.km : units.parseDistance(text);
  if (km === undefined || km > MAX_ODOMETER_KM) return fail(problem("mileage.errors.badKm", { typed: text }));
  const draft = { date, km };
  const conflict = conflictingReading(context.readings, draft, context.editingId);
  if (conflict) return fail(problem("mileage.errors.backwards", { date: units.day(conflict.date), distance: units.distance(conflict.km) }));
  return ok(draft);
}

/** Like checkOdometer, but an empty field is fine and gives null: no reading. */
export function checkOptionalOdometer(
  typed: string,
  date: string,
  context: ReadingContext,
  units: Units,
): Result<ReadingDraft | null, Problem> {
  return typed.trim() ? checkOdometer(typed, date, context, units) : ok(null);
}

export interface ServiceFormValues {
  date: string;
  odometer: string;
  notes: string;
}

/** A service from the form; its odometer is optional. */
export function toServiceDraft(values: ServiceFormValues, context: ReadingContext, units: Units): Result<ServiceDraft, Problem> {
  if (!isDay(values.date)) return fail(problem("service.errors.needDate"));
  if (values.date > context.today) return fail(problem("service.errors.future"));
  const reading = checkOptionalOdometer(values.odometer, values.date, context, units);
  if (!reading.ok) return reading;
  return ok({ date: values.date, km: reading.value?.km, notes: values.notes.trim() });
}

export interface IntervalFormValues {
  everyKm: string;
  everyMonths: string;
}

/**
 * An interval from the form: at least one of the two, each a positive number
 * (months whole). `original` keeps a stored distance exactly when its text is unchanged.
 */
export function toInterval(
  values: IntervalFormValues,
  units: Units,
  original?: { text: string; km: number },
): Result<ServiceInterval, Problem> {
  const kmText = values.everyKm.trim();
  const monthsText = values.everyMonths.trim();
  if (!kmText && !monthsText) return fail(problem("service.errors.needOne"));
  const interval: ServiceInterval = {};
  if (kmText) {
    const km = original && kmText === original.text.trim() ? original.km : units.parseDistance(kmText);
    if (km === undefined || km <= 0) return fail(problem("service.errors.badKm", { typed: kmText }));
    interval.everyKm = km;
  }
  if (monthsText) {
    const months = Number(monthsText);
    if (!Number.isInteger(months) || months <= 0) return fail(problem("service.errors.badMonths", { typed: monthsText }));
    interval.everyMonths = months;
  }
  return ok(interval);
}
