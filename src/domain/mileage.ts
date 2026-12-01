// Odometer readings, services, and what can be worked out from them.
// Distances are in kilometres; days are "YYYY-MM-DD" calendar days.

export interface Reading {
  id: number;
  carId: number;
  date: string;
  km: number;
  /** Logged when this modification was installed. */
  modId?: number;
  /** Logged with this service. */
  serviceId?: number;
  /** Logged with this fuel cost. */
  costId?: number;
  createdAt: number;
}

export interface ReadingDraft {
  date: string;
  km: number;
}

export interface Service {
  id: number;
  carId: number;
  date: string;
  km?: number;
  notes: string;
  createdAt: number;
}

export type ServiceDraft = Omit<Service, "id" | "carId" | "createdAt">;

/** How often the car should be serviced: every so many kilometres or months, whichever comes first. */
export interface ServiceInterval {
  everyKm?: number;
  everyMonths?: number;
}

/** A common interval when none has been set: 10,000 km or a year. */
export const DEFAULT_SERVICE_INTERVAL: Required<ServiceInterval> = { everyKm: 10_000, everyMonths: 12 };

/** How often the app asks for a new reading. */
export const READING_EVERY_DAYS = 30;
/** "Soon" means within this many days, or within this share of the interval's distance. */
export const SOON_DAYS = 30;
export const SOON_SHARE = 0.1;

const DAY_MS = 86_400_000;
export const DAYS_PER_MONTH = 365.25 / 12;

/** Days since 1970-01-01 for a calendar day, for arithmetic. */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function dayFromNumber(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

export function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/** Oldest first; on the same day, the lower reading first. */
export function sortReadings<T extends Pick<Reading, "date" | "km">>(readings: T[]): T[] {
  return [...readings].sort((a, b) => (a.date === b.date ? a.km - b.km : a.date < b.date ? -1 : 1));
}

/**
 * The odometer on `day`, drawn as a straight line between readings; undefined
 * outside the readings. With several readings that day, `edge` picks the first
 * ("start") or the last ("end") of them.
 */
export function odometerAt(
  sorted: readonly Pick<Reading, "date" | "km">[],
  day: string,
  edge: "start" | "end" = "end",
): number | undefined {
  if (sorted.length === 0) return undefined;
  const n = dayNumber(day);
  if (n < dayNumber(sorted[0].date) || n > dayNumber(sorted[sorted.length - 1].date)) return undefined;
  const sameDay = sorted.filter((reading) => reading.date === day);
  if (sameDay.length > 0) return (edge === "start" ? sameDay[0] : sameDay[sameDay.length - 1]).km;
  const afterIndex = sorted.findIndex((reading) => dayNumber(reading.date) > n);
  const before = sorted[afterIndex - 1];
  const after = sorted[afterIndex];
  const b = dayNumber(before.date);
  return before.km + ((after.km - before.km) * (n - b)) / (dayNumber(after.date) - b);
}

/** Average distance per month over all readings; undefined until they span two weeks. */
export function averagePerMonth(sorted: Pick<Reading, "date" | "km">[]): number | undefined {
  if (sorted.length < 2) return undefined;
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const days = dayNumber(last.date) - dayNumber(first.date);
  if (days < 14) return undefined;
  return ((last.km - first.km) / days) * DAYS_PER_MONTH;
}

export interface MonthDistance {
  /** "YYYY-MM" */
  month: string;
  /** Distance driven in the part of the month the readings cover; undefined when they cover none of it. */
  km?: number;
  /** True when the readings cover only part of the month. */
  partial: boolean;
}

/** Distance per month for the `count` months up to and including `today`'s month, oldest first. */
export function monthlyDistances(sorted: readonly Pick<Reading, "date" | "km">[], today: string, count: number): MonthDistance[] {
  const months: MonthDistance[] = [];
  const thisMonth = today.slice(0, 7) + "-01";
  for (let back = count - 1; back >= 0; back--) {
    const start = addMonths(thisMonth, -back);
    const next = addMonths(start, 1);
    months.push({ month: start.slice(0, 7), ...distanceBetween(sorted, start, next) });
  }
  return months;
}

/** Distance driven from `from` (inclusive) to `to` (exclusive), over the part the readings cover. */
function distanceBetween(sorted: readonly Pick<Reading, "date" | "km">[], from: string, to: string): { km?: number; partial: boolean } {
  if (sorted.length < 2) return { partial: true };
  const coveredFrom = Math.max(dayNumber(from), dayNumber(sorted[0].date));
  const coveredTo = Math.min(dayNumber(to), dayNumber(sorted[sorted.length - 1].date));
  if (coveredTo <= coveredFrom) return { partial: true };
  // from the start of the first day; to the start of the next month, or the end of the last reading's day
  const partial = coveredFrom > dayNumber(from) || coveredTo < dayNumber(to);
  const a = odometerAt(sorted, dayFromNumber(coveredFrom), "start") as number;
  const b = odometerAt(sorted, dayFromNumber(coveredTo), partial && coveredTo < dayNumber(to) ? "end" : "start") as number;
  return { km: Math.max(0, b - a), partial };
}

/** Whether a new reading is due, and how many days the last one is old (none yet: no days, not due). */
export type ReadingReminder = { due: true; daysSince: number } | { due: false; daysSince?: number };

/**
 * A new reading is due when the last one is a month old. A car with no reading
 * yet is not nagged about: tracking starts with the first one.
 */
export function readingReminder(sorted: Pick<Reading, "date">[], today: string): ReadingReminder {
  const last = sorted[sorted.length - 1];
  if (!last) return { due: false };
  const daysSince = dayNumber(today) - dayNumber(last.date);
  return daysSince >= READING_EVERY_DAYS ? { due: true, daysSince } : { due: false, daysSince };
}

/** What the rest of the app needs to know of a car's mileage: the reminder and how the service stands. */
export interface MileageSignals {
  /** Says whether a reading is due, and whether there is one at all. */
  reminder: ReadingReminder;
  /** Absent until a service is logged. */
  outlook?: ServiceOutlook;
}

/** "unknown" when neither the distance nor the date of the next service can be told. */
export type ServiceState = "ok" | "soon" | "overdue" | "unknown";

export interface ServiceOutlook {
  state: ServiceState;
  /** The odometer at which the next service is due, if the last service's odometer is known or can be estimated. */
  dueKm?: number;
  /** True when the last service had no odometer and it was estimated from the readings around it. */
  estimated?: boolean;
  /** Distance left until then (negative when past). */
  kmLeft?: number;
  /** The day the interval's months run out. */
  dueDate?: string;
  /** The day the car is expected to reach `dueKm` at its average pace. */
  expectedDate?: string;
  /** The earlier of `dueDate` and `expectedDate`: when to plan the service. */
  planBy?: string;
}

/** When the next service is due, from the last service, the interval and the readings. Undefined before any service is logged. */
export function serviceOutlook(
  lastService: Pick<Service, "date" | "km"> | undefined,
  interval: ServiceInterval,
  sorted: Pick<Reading, "date" | "km">[],
  today: string,
): ServiceOutlook | undefined {
  if (!lastService) return undefined;
  const outlook: ServiceOutlook = { state: "ok" };
  const current = sorted[sorted.length - 1];
  const perMonth = averagePerMonth(sorted);

  if (interval.everyMonths) outlook.dueDate = addMonths(lastService.date, interval.everyMonths);
  const serviceKm = lastService.km ?? odometerAt(sorted, lastService.date);
  if (interval.everyKm && serviceKm !== undefined) {
    outlook.estimated = lastService.km === undefined;
    outlook.dueKm = serviceKm + interval.everyKm;
    if (current) {
      outlook.kmLeft = outlook.dueKm - current.km;
      if (perMonth && perMonth > 0 && outlook.kmLeft > 0) {
        const days = Math.round((outlook.kmLeft / perMonth) * DAYS_PER_MONTH);
        outlook.expectedDate = dayFromNumber(dayNumber(current.date) + days);
      }
    }
  }
  const dates = [outlook.dueDate, outlook.expectedDate].filter((day): day is string => Boolean(day));
  outlook.planBy = dates.sort()[0];

  if (outlook.dueKm === undefined && outlook.dueDate === undefined) return { state: "unknown" };
  // planBy includes the date expected at the current pace, so a stale last reading still turns overdue
  const daysLeft = outlook.planBy === undefined ? undefined : dayNumber(outlook.planBy) - dayNumber(today);
  // exactly at the due distance is "due now" (soon); past it, overdue
  const overdue = (outlook.kmLeft !== undefined && outlook.kmLeft < 0) || (daysLeft !== undefined && daysLeft <= 0);
  const soonByKm = outlook.kmLeft !== undefined && interval.everyKm !== undefined && outlook.kmLeft <= interval.everyKm * SOON_SHARE;
  const soonByDays = daysLeft !== undefined && daysLeft <= SOON_DAYS;
  outlook.state = overdue ? "overdue" : soonByKm || soonByDays ? "soon" : "ok";
  return outlook;
}

/** The most recent service. */
export function lastServiceOf<T extends Pick<Service, "date" | "createdAt">>(services: T[]): T | undefined {
  return services.reduce<T | undefined>(
    (latest, service) =>
      !latest || service.date > latest.date || (service.date === latest.date && service.createdAt > latest.createdAt) ? service : latest,
    undefined,
  );
}

/** What a reading can be logged with: a modification, a service or a fuel cost. */
export type ReadingLink = { modId: number } | { serviceId: number } | { costId: number };

/** A link as the reading's field that holds it, and the id in it. */
export function linkField(link: ReadingLink): { field: "modId" | "serviceId" | "costId"; id: number } {
  if ("modId" in link) return { field: "modId", id: link.modId };
  if ("serviceId" in link) return { field: "serviceId", id: link.serviceId };
  return { field: "costId", id: link.costId };
}

/** The reading logged with a modification, a service or a fuel cost, if any. */
export function readingFor(readings: Reading[], link: ReadingLink): Reading | undefined {
  const { field, id } = linkField(link);
  return readings.find((reading) => reading[field] === id);
}

/**
 * A reading that would make the odometer go backwards: a higher number on an
 * earlier day (the latest such reading), or else a lower number on a later day
 * (the earliest such). `ignoreId` skips the reading being edited.
 */
export function conflictingReading<T extends Pick<Reading, "id" | "date" | "km">>(
  readings: T[],
  draft: ReadingDraft,
  ignoreId?: number,
): T | undefined {
  const others = sortReadings(readings.filter((reading) => reading.id !== ignoreId));
  const earlierHigher = others.filter((reading) => reading.date < draft.date && reading.km > draft.km);
  const laterLower = others.filter((reading) => reading.date > draft.date && reading.km < draft.km);
  return earlierHigher[earlierHigher.length - 1] ?? laterLower[0];
}
