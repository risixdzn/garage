import type { Car } from "@/domain/car";
import {
  DEFAULT_SERVICE_INTERVAL,
  averagePerMonth,
  dayNumber,
  lastServiceOf,
  monthlyDistances,
  odometerAt,
  readingReminder,
  serviceOutlook,
  sortReadings,
  type MonthDistance,
  type Reading,
  type ReadingReminder,
  type Service,
  type ServiceInterval,
  type ServiceOutlook,
} from "@/domain/mileage";

/** The months "this month" and "the busiest month" are picked from. */
const RECENT_MONTHS = 12;

/** Everything the screens show about a car's mileage and service, worked out once. */
export interface MileageSummary {
  /** Oldest first. */
  readings: Reading[];
  current?: Reading;
  perMonth?: number;
  perYear?: number;
  /** Distance this calendar month so far (from the readings). */
  thisMonth?: number;
  months: MonthDistance[];
  busiest?: MonthDistance;
  tracked?: { km: number; days: number };
  reminder: ReadingReminder;
  lastService?: Service;
  interval: ServiceInterval;
  intervalIsDefault: boolean;
  outlook?: ServiceOutlook;
  /** Distance since the last service, when its odometer is known or can be estimated. */
  sinceService?: number;
  /** True when that service had no odometer and its value was estimated from the readings. */
  sinceServiceEstimated: boolean;
}

export function summarizeMileage(
  car: Pick<Car, "serviceInterval">,
  readings: Reading[],
  services: Service[],
  today: string,
): MileageSummary {
  const sorted = sortReadings(readings);
  const first = sorted[0];
  const current = sorted[sorted.length - 1];
  const perMonth = averagePerMonth(sorted);
  const months = monthlyDistances(sorted, today, RECENT_MONTHS);
  const interval = car.serviceInterval ?? DEFAULT_SERVICE_INTERVAL;
  const lastService = lastServiceOf(services);
  const busiest = months.reduce<MonthDistance | undefined>((top, month) => ((month.km ?? 0) > (top?.km ?? 0) ? month : top), undefined);
  return {
    readings: sorted,
    current,
    perMonth,
    perYear: perMonth === undefined ? undefined : perMonth * 12,
    thisMonth: months[months.length - 1]?.km,
    months,
    busiest,
    tracked:
      first && current && first !== current
        ? { km: current.km - first.km, days: dayNumber(current.date) - dayNumber(first.date) }
        : undefined,
    reminder: readingReminder(sorted, today),
    lastService,
    interval,
    intervalIsDefault: !car.serviceInterval,
    outlook: serviceOutlook(lastService, interval, sorted, today),
    sinceService: sinceService(lastService, sorted),
    sinceServiceEstimated: lastService !== undefined && lastService.km === undefined,
  };
}

/** Distance since the last service: from its odometer, or estimated from the readings around its date. */
function sinceService(lastService: Service | undefined, sorted: Reading[]): number | undefined {
  const current = sorted[sorted.length - 1];
  if (!lastService || !current) return undefined;
  const atService = lastService.km ?? odometerAt(sorted, lastService.date);
  return atService === undefined ? undefined : current.km - atService;
}

/** Does the car need the person's attention: a reading due, or a service soon or overdue? */
export function needsAttention(summary: Pick<MileageSummary, "reminder" | "outlook">): boolean {
  return summary.reminder.due || summary.outlook?.state === "soon" || summary.outlook?.state === "overdue";
}

/** Distance driven since a reading, e.g. the one logged when a part was installed. */
export function distanceSince(summary: Pick<MileageSummary, "current">, reading: Reading | undefined): number | undefined {
  if (!reading || !summary.current) return undefined;
  return summary.current.km - reading.km;
}
