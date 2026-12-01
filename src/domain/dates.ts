// Dates are plain calendar days, "YYYY-MM-DD", in the phone's own time zone:
// the day you bought a part should not shift when you travel.

const pad = (n: number) => String(n).padStart(2, "0");

export function dayOf(time: number | Date): string {
  const d = new Date(time);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The month ("YYYY-MM") `by` months after `month` (before, when negative). */
export function addToMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + by;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

/** Months from `from` to `to` ("YYYY-MM"), counting both. */
export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm) + 1;
}

/** Day `day` of `month` ("YYYY-MM"), or the month's last day when it is shorter (the 31st of February is the 28th or 29th). */
export function dayInMonth(month: string, day: number): string {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${pad(Math.min(day, last))}`;
}

/** The day `days` days after `day` (before, when negative). */
export function addDays(day: string, days: number): string {
  const moved = new Date(day + "T00:00:00Z");
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

export function today(): string {
  return dayOf(new Date());
}

/** A well-formed day. Years before 1900 only appear half-way through typing a date on a keyboard. */
export function isDay(s: string | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return Number(s.slice(0, 4)) >= 1900 && !Number.isNaN(new Date(s + "T00:00:00").getTime());
}

/** Which comes first when a date is written with numbers: the day (15/03/2026) or the month (03/15/2026). */
export type DayOrder = "dayFirst" | "monthFirst";

/** How the given language writes dates with numbers. */
export function dayOrderOf(locale: string): DayOrder {
  const parts = new Intl.DateTimeFormat(locale).formatToParts(new Date(2026, 0, 2));
  const types = parts.map((part) => part.type);
  return types.indexOf("month") < types.indexOf("day") ? "monthFirst" : "dayFirst";
}

/** The three numbers of a date typed as 15/03/2026, 15-3-26 or 15.03.2026, with or without a time after it. */
const TYPED_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:[ T]\d{1,2}:\d{2}.*)?$/;
/** A date with the year first, as computers write it: 2026-03-15, also with a time after it. */
const YEAR_FIRST_DATE = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:[ T]\d{1,2}:\d{2}.*)?$/;

/**
 * A date typed by hand or written by a spreadsheet, as a day. `order` says
 * what 03/04/2026 means; a year of two digits is the one within fifty years
 * of `thisYear`. Undefined when it is not a date.
 */
export function parseDay(typed: string, order: DayOrder, thisYear = new Date().getFullYear()): string | undefined {
  const text = typed.trim();
  const yearFirst = YEAR_FIRST_DATE.exec(text);
  if (yearFirst) return dayFrom(Number(yearFirst[1]), Number(yearFirst[2]), Number(yearFirst[3]));
  const match = TYPED_DATE.exec(text);
  if (!match) return undefined;
  const [first, second] = [Number(match[1]), Number(match[2])];
  const year = match[3].length === 4 ? Number(match[3]) : fullYear(Number(match[3]), thisYear);
  return order === "dayFirst" ? dayFrom(year, second, first) : dayFrom(year, first, second);
}

/**
 * What order a column of typed dates is in: a 15 in the first place can only
 * be a day, in the second only a month. When no date settles it, `fallback`.
 */
export function guessDayOrder(typed: readonly string[], fallback: DayOrder): DayOrder {
  const matches = typed.map((text) => TYPED_DATE.exec(text.trim())).filter((match) => match !== null);
  const onlyDay = (number: string) => Number(number) > 12 && Number(number) <= 31;
  const dayFirst = matches.some((match) => onlyDay(match[1]));
  const monthFirst = matches.some((match) => onlyDay(match[2]));
  if (dayFirst === monthFirst) return fallback;
  return dayFirst ? "dayFirst" : "monthFirst";
}

/** A day written with numbers in the given order: 15/03/2026 or 03/15/2026. */
export function dayAsTyped(day: string, order: DayOrder): string {
  const [year, month, date] = day.split("-");
  return order === "dayFirst" ? `${date}/${month}/${year}` : `${month}/${date}/${year}`;
}

function dayFrom(year: number, month: number, date: number): string | undefined {
  const day = `${year}-${pad(month)}-${pad(date)}`;
  // JavaScript rolls 31/02 over into March; a day that does not come back the same never existed
  return isDay(day) && dayOf(new Date(year, month - 1, date)) === day ? day : undefined;
}

/** 26 is 2026 and 98 is 1998: the year with those two digits that is nearest to this one, the past one when two are as near. */
function fullYear(twoDigits: number, thisYear: number): number {
  const sameCentury = thisYear - (thisYear % 100) + twoDigits;
  if (sameCentury >= thisYear + 50) return sameCentury - 100;
  if (sameCentury < thisYear - 50) return sameCentury + 100;
  return sameCentury;
}

/** "12 Nov" for this year, "12 Nov 2024" otherwise, in the given language. */
export function formatDay(day: string, locale: string): string {
  if (!isDay(day)) return day;
  const [y, m, d] = day.split("-").map(Number);
  const sameYear = y === new Date().getFullYear();
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: sameYear ? undefined : "numeric" }).format(
    new Date(y, m - 1, d),
  );
}
