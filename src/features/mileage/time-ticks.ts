import { addToMonth, monthsBetween } from "@/domain/dates";
import { dayNumber } from "@/domain/mileage";
import type { Format } from "@/i18n/use-format";

/** Over more months than this, the time under a chart is marked by years. */
const LONG_SPAN = 24;

/** About this many points in time under a chart; fewer fit a narrow phone. */
const X_TICKS = 4;

/**
 * A few points in time under a chart: over a couple of years, each year's
 * start; over fewer months, months spread out and lined up so January (shown
 * as its year) is among them; within a month or two, the two ends by day.
 */
export function timeTicks(from: string, to: string, format: Pick<Format, "day" | "month">): { x: number; label: string }[] {
  const count = monthsBetween(from.slice(0, 7), to.slice(0, 7));
  if (count <= 2) return [from, to].map((day) => ({ x: dayNumber(day), label: format.day(day) }));
  const ticks: { x: number; label: string }[] = [];
  if (count > LONG_SPAN) {
    const first = Number(from.slice(0, 4)) + 1;
    const last = Number(to.slice(0, 4));
    const step = Math.max(1, Math.ceil((last - first + 1) / X_TICKS));
    for (let year = first; year <= last; year += step) ticks.push({ x: dayNumber(year + "-01-01"), label: String(year) });
    return ticks;
  }
  // a step that divides the year, so the ticks fall evenly around each January
  const step = [1, 2, 3, 4, 6, 12].find((each) => each >= count / X_TICKS) || 12;
  for (let i = 1; i < count; i++) {
    const month = addToMonth(from.slice(0, 7), i);
    // counted from January, so January always gets a label when it is in view
    if ((Number(month.slice(5, 7)) - 1) % step !== 0) continue;
    ticks.push({ x: dayNumber(month + "-01"), label: month.endsWith("-01") ? month.slice(0, 4) : format.month(month, { month: "short" }) });
  }
  return ticks;
}
