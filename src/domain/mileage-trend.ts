// How a car's mileage evolves: its odometer over a stretch of time, the same
// carried on ahead at its average pace, the milestones that pace reaches, the
// distance of each month (past and expected), and fuel consumption over time.
import { addToMonth, monthsBetween } from "./dates";
import { consumptionOver, fuelLegs } from "./fuel";
import type { Cost } from "./costs";
import {
  DAYS_PER_MONTH,
  addMonths,
  dayFromNumber,
  dayNumber,
  monthlyDistances,
  odometerAt,
  type MonthDistance,
  type Reading,
} from "./mileage";

/** How far back the charts look. */
export const TREND_RANGES = ["6m", "1y", "all"] as const;
export type TrendRange = (typeof TREND_RANGES)[number];

/** For each range, the months it looks back (all of it when absent) and how far ahead the projection goes. */
const SPANS: Record<TrendRange, { back?: number; ahead: number }> = {
  "6m": { back: 6, ahead: 3 },
  "1y": { back: 12, ahead: 6 },
  all: { ahead: 12 },
};

/** "All of it" draws at most this many months of bars. */
const MAX_BAR_MONTHS = 24;

export interface TrendPoint {
  day: string;
  km: number;
}

/**
 * What the average pace is expected to reach, and when: the next service (by
 * its odometer, or by its date when that comes first: `byDate`), or a round number.
 */
export type Milestone = { kind: "service"; km: number; day: string; byDate: boolean } | { kind: "round"; km: number; day: string };

export interface OdometerTrend {
  /** The first and last day the chart spans. */
  from: string;
  to: string;
  /** The readings in the stretch, oldest first; it starts with the odometer at `from` when there were readings before. */
  history: TrendPoint[];
  /** The odometer carried on at the average pace, from the last reading (or `from`) to `to`; empty without a pace. */
  projection: TrendPoint[];
  /** How many months ahead of today the projection goes. */
  aheadMonths: number;
  /** The day of the last reading, where the projection is carried on from. */
  lastReading: string;
  /** The service due and the round numbers the projection reaches after today and by `to`, soonest first. */
  milestones: Milestone[];
}

/** The odometer on `day` carried on from the last reading at `pace` (distance per month). */
function projectOdometer(last: TrendPoint, pace: number, day: string): number {
  return last.km + (pace * (dayNumber(day) - dayNumber(last.day))) / DAYS_PER_MONTH;
}

/** The day the odometer reaches `km` at `pace`, carried on from the last reading. */
function dayReaching(last: TrendPoint, pace: number, km: number): string {
  return dayFromNumber(dayNumber(last.day) + Math.ceil(((km - last.km) / pace) * DAYS_PER_MONTH));
}

/** What the projection goes by: the average distance per month, and the milestones worth marking on the way. */
export interface ProjectionOptions {
  pace?: number;
  /** When the next service is due: at an odometer, by a day, or both (whichever comes first). */
  serviceDue?: { km?: number; date?: string };
  /** Mark each multiple of this (10.000 of the distance unit shown, in kilometres). */
  roundKm?: number;
}

/**
 * The odometer over `range` up to today and on ahead at the average pace, with
 * the milestones on the way that come after today. Undefined without readings.
 */
export function odometerTrend(
  sorted: readonly Pick<Reading, "date" | "km">[],
  range: TrendRange,
  today: string,
  { pace, serviceDue, roundKm }: ProjectionOptions,
): OdometerTrend | undefined {
  const first = sorted[0];
  const lastReading = sorted[sorted.length - 1];
  if (!first || !lastReading) return undefined;
  const { back, ahead } = SPANS[range];
  const windowStart = back === undefined ? first.date : addMonths(today, -back);
  const from = windowStart > first.date ? windowStart : first.date;
  const to = addMonths(today, ahead);
  const inside = sorted.filter((reading) => reading.date >= from).map(({ date, km }) => ({ day: date, km }));
  const atFrom = odometerAt(sorted, from, "end");
  const history = atFrom !== undefined && (inside.length === 0 || inside[0].day > from) ? [{ day: from, km: atFrom }, ...inside] : inside;
  const last = { day: lastReading.date, km: lastReading.km };
  if (pace === undefined || pace <= 0)
    return { from, to, history, projection: [], aheadMonths: ahead, lastReading: lastReading.date, milestones: [] };
  // a last reading before the stretch starts the line where the stretch does
  const start = last.day >= from ? last : { day: from, km: projectOdometer(last, pace, from) };
  const projection = [start, { day: to, km: projectOdometer(last, pace, to) }];
  const end = projection[1].km;
  const milestones: Milestone[] = [];
  const service = serviceMilestone(last, pace, serviceDue);
  if (service && service.day <= to) milestones.push(service);
  if (roundKm !== undefined) {
    for (let km = Math.floor(last.km / roundKm) * roundKm + roundKm; km <= end; km += roundKm) {
      // a service due right on a round number says it already
      if (!service || service.byDate || service.km !== km) milestones.push({ kind: "round", km, day: dayReaching(last, pace, km) });
    }
  }
  // what the pace should have reached before today is no expectation any more
  const expected = milestones.filter((milestone) => milestone.day > today).sort((a, b) => a.day.localeCompare(b.day));
  return { from, to, history, projection, aheadMonths: ahead, lastReading: lastReading.date, milestones: expected };
}

/** The next service as a milestone: the day the pace reaches its odometer, or its date if that comes first. */
function serviceMilestone(
  last: TrendPoint,
  pace: number,
  due: ProjectionOptions["serviceDue"],
): Extract<Milestone, { kind: "service" }> | undefined {
  // overdue by distance already: not something to look forward to
  if (!due || (due.km !== undefined && due.km <= last.km)) return undefined;
  const byKm = due.km !== undefined && due.km > last.km ? dayReaching(last, pace, due.km) : undefined;
  if (due.date !== undefined && (byKm === undefined || due.date < byKm)) {
    return { kind: "service", km: projectOdometer(last, pace, due.date), day: due.date, byDate: true };
  }
  return byKm !== undefined && due.km !== undefined ? { kind: "service", km: due.km, day: byKm, byDate: false } : undefined;
}

/** A month's distance: driven (`MonthDistance`), or expected at the average pace. */
export type MonthBar = (MonthDistance & { projected: false }) | { month: string; km: number; partial: false; projected: true };

/** The distance of each month over `range`, and of the months ahead at `pace`. */
export function monthlyTrend(
  sorted: readonly Pick<Reading, "date" | "km">[],
  range: TrendRange,
  today: string,
  pace: number | undefined,
): MonthBar[] {
  const first = sorted[0];
  if (!first) return [];
  const { back, ahead } = SPANS[range];
  const count = Math.min(back === undefined ? monthsBetween(first.date.slice(0, 7), today.slice(0, 7)) : back, MAX_BAR_MONTHS);
  const past: MonthBar[] = monthlyDistances(sorted, today, count).map((month) => ({ ...month, projected: false }));
  if (pace === undefined || pace <= 0) return past;
  const future: MonthBar[] = Array.from({ length: ahead }, (_, i) => ({
    month: addToMonth(today.slice(0, 7), i + 1),
    km: pace,
    partial: false,
    projected: true,
  }));
  return [...past, ...future];
}

export interface ConsumptionPoint {
  day: string;
  kmPerLiter: number;
}

/** More stretches than this in view are drawn month by month, or the line turns into a blur. */
const MAX_CONSUMPTION_POINTS = 60;

/**
 * Consumption over time: each measured stretch in `range` by the day it ended
 * (or, when there are many, each month's stretches together, on the 15th), and their average.
 */
export function consumptionTrend(
  costs: readonly Cost[],
  range: TrendRange,
  today: string,
): { points: ConsumptionPoint[]; average?: number } {
  const { back } = SPANS[range];
  const from = back === undefined ? "" : addMonths(today, -back);
  const legs = fuelLegs(costs).filter((leg) => leg.date >= from);
  const points =
    legs.length > MAX_CONSUMPTION_POINTS
      ? [...new Set(legs.map((leg) => leg.date.slice(0, 7)))].map((month) => ({
          day: month + "-15",
          kmPerLiter: consumptionOver(legs.filter((leg) => leg.date.startsWith(month))).kmPerLiter,
        }))
      : legs.map((leg) => ({ day: leg.date, kmPerLiter: leg.km / leg.liters }));
  return { points, average: legs.length > 0 ? consumptionOver(legs).kmPerLiter : undefined };
}

/** What the next `months` should take at `pace`: the distance, and the fuel and its cost at the average consumption. */
export function aheadAtPace(
  pace: number,
  months: number,
  consumption?: { kmPerLiter: number; costPerKm: number },
): { km: number; liters?: number; fuelCost?: number } {
  const km = pace * months;
  if (!consumption) return { km };
  return { km, liters: km / consumption.kmPerLiter, fuelCost: km * consumption.costPerKm };
}
