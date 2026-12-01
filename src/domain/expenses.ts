// The money that goes into the cars — modifications bought or installed, and
// running costs (fuel, insurance, IPVA…), one-off or recurring — as dated
// records: added up by period, held against a monthly budget and against what
// was planned, projected ahead, and what the numbers suggest.
import { COST_TYPES, duePayments, type Cost, type CostType, type DuePayment, type Recurring } from "./costs";
import { addDays, addToMonth, monthsBetween } from "./dates";
import { modTotal, versusEstimate, type Mod } from "./mod";
import { groupByName } from "./terms";

/** Everything that costs money, for one car or all of them. */
export interface Spending {
  mods: readonly Mod[];
  costs: readonly Cost[];
  recurring: readonly Recurring[];
}

/** What an expense was spent on, to add up by: a modification's category in the person's words ("" for none), or a kind of running cost. */
export type SpentOn = { kind: "category"; name: string } | { kind: "cost"; type: CostType };

/** Where a record's money comes from: an expense of a modification, a stored payment, or a recurring cost's payment counted by itself. */
export type ExpenseSource = { kind: "mod"; mod: Mod; label: string } | { kind: "cost"; cost: Cost } | { kind: "due"; payment: DuePayment };

/** One amount of money that went, on a day. */
export interface ExpenseRecord {
  source: ExpenseSource;
  carId: number;
  amount: number;
  /** The day the money went; undefined when it is not known (only a modification's can be unknown). */
  day?: string;
  on: SpentOn;
  /** Part of a recurring cost: known ahead, and no part of the spending habit. */
  recurring: boolean;
}

/** The day a modification's money went: when it was bought, or installed when that is the only date known. */
export function paidOn(mod: Pick<Mod, "dates">): string | undefined {
  return mod.dates.bought || mod.dates.installed;
}

/**
 * Every amount that went up to `today` (and whatever is dated later by hand),
 * the newest first and the undated last: the expenses of what is bought or
 * installed (what is planned is not spent yet), the payments stored (one
 * marked as not made is there for nothing), and the
 * recurring costs' payments due so far that no stored payment stands in for.
 */
export function expenseRecords(spending: Spending, today: string): ExpenseRecord[] {
  const fromMods = spending.mods
    .filter((mod) => mod.status !== "planned")
    .flatMap((mod) =>
      mod.expenses
        .filter((expense) => expense.amount !== 0)
        .map((expense): ExpenseRecord => ({
          source: { kind: "mod", mod, label: expense.label },
          carId: mod.carId,
          amount: expense.amount,
          day: paidOn(mod),
          on: { kind: "category", name: mod.category },
          recurring: false,
        })),
    );
  const fromCosts = spending.costs
    // a payment marked as not made stays listed, for nothing, so it can be opened and counted again
    .filter((cost) => cost.skipped || cost.amount !== 0)
    .map((cost): ExpenseRecord => ({
      source: { kind: "cost", cost },
      carId: cost.carId,
      amount: cost.amount,
      day: cost.date,
      on: { kind: "cost", type: cost.type },
      recurring: cost.recurringId !== undefined,
    }));
  const fromDue = duePayments(spending.recurring, spending.costs, firstStart(spending.recurring), today).map(dueRecord);
  return [...fromMods, ...fromCosts, ...fromDue].sort(newestFirst);
}

function dueRecord(payment: DuePayment): ExpenseRecord {
  const { recurring, due } = payment;
  return {
    source: { kind: "due", payment },
    carId: recurring.carId,
    amount: recurring.amount,
    day: due,
    on: { kind: "cost", type: recurring.type },
    recurring: true,
  };
}

/** The earliest day any of the recurring costs starts ("" with none, which every day comes after). */
function firstStart(recurring: readonly Recurring[]): string {
  return recurring.reduce((first, each) => (!first || each.start < first ? each.start : first), "");
}

/** The recurring costs' payments due after `today` up to `until`, the soonest first: money known ahead. */
export function upcoming(spending: Pick<Spending, "costs" | "recurring">, today: string, until: string): DuePayment[] {
  return duePayments(spending.recurring, spending.costs, addDays(today, 1), until).sort((a, b) => a.due.localeCompare(b.due));
}

function newestFirst(a: ExpenseRecord, b: ExpenseRecord): number {
  if (!a.day) return b.day ? 1 : 0;
  if (!b.day) return -1;
  return b.day.localeCompare(a.day);
}

function sum(records: readonly { amount: number }[]): number {
  return records.reduce((total, record) => total + record.amount, 0);
}

function sumDue(payments: readonly DuePayment[]): number {
  return payments.reduce((total, payment) => total + payment.recurring.amount, 0);
}

// --- periods

export const PERIOD_KINDS = ["month", "year", "all"] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];

/** A stretch of time to add the money up over: a month ("YYYY-MM"), a year ("YYYY"), or all of it. */
export type Period = { kind: "month"; month: string } | { kind: "year"; year: string } | { kind: "all" };

/** The period of that kind that `day` falls in. */
export function periodOf(kind: PeriodKind, day: string): Period {
  if (kind === "month") return { kind, month: day.slice(0, 7) };
  if (kind === "year") return { kind, year: day.slice(0, 4) };
  return { kind };
}

/** The period `by` steps later (earlier when negative); "all" stays as it is. */
export function shiftPeriod(period: Period, by: number): Period {
  if (period.kind === "month") return { kind: "month", month: addToMonth(period.month, by) };
  if (period.kind === "year") return { kind: "year", year: String(Number(period.year) + by) };
  return period;
}

/**
 * The period of another kind nearest to `period`: a month becomes its year; a
 * past year becomes its December, any other today's month; all of
 * it becomes the one of today.
 */
export function withKind(period: Period, kind: PeriodKind, today: string): Period {
  if (period.kind === kind) return period;
  if (period.kind === "month") return periodOf(kind, period.month + "-01");
  if (period.kind === "year" && period.year < today.slice(0, 4)) return periodOf(kind, period.year + "-12-01");
  return periodOf(kind, today);
}

/** Whether a day falls in the period. A record without a day only counts in "all". */
export function inPeriod(period: Period, day: string | undefined): boolean {
  if (period.kind === "all") return true;
  if (!day) return false;
  return day.startsWith((period.kind === "month" ? period.month : period.year) + "-");
}

export function samePeriod(a: Period, b: Period): boolean {
  if (a.kind === "month" && b.kind === "month") return a.month === b.month;
  if (a.kind === "year" && b.kind === "year") return a.year === b.year;
  return a.kind === "all" && b.kind === "all";
}

/** Whether there is anything before the period: it starts after the day of the first expense. */
export function startsAfter(period: Period, firstDay: string | undefined): boolean {
  if (!firstDay || period.kind === "all") return false;
  return period.kind === "month" ? period.month > firstDay.slice(0, 7) : period.year > firstDay.slice(0, 4);
}

/** Whether the period is the one `today` is in, or one still to come. */
export function isUnderWay(period: Period, today: string): boolean {
  if (period.kind === "all") return true;
  return period.kind === "month" ? period.month >= today.slice(0, 7) : period.year >= today.slice(0, 4);
}

/** A monthly budget over the period: once for a month, twelve times for a year; none for all of it. */
export function budgetFor(period: Period, monthly: number): number | undefined {
  if (period.kind === "month") return monthly;
  if (period.kind === "year") return monthly * 12;
  return undefined;
}

// --- over time

/** A bar of the chart: the money of one period, and what recurring costs will still take in it. */
export interface PeriodAmount {
  period: Period;
  amount: number;
  ahead: number;
}

/**
 * The bars that put the period in context: for a month, twelve months around
 * it; for a year, its months; for all of it, each year from the first expense
 * to today's. The twelve months are a fixed stretch counted back from today's
 * (the last twelve, the twelve before…), so choosing another month in view
 * keeps the same bars.
 */
export function barsFor(period: Period, records: readonly ExpenseRecord[], ahead: readonly DuePayment[], today: string): PeriodAmount[] {
  const barOf = (bar: Period): PeriodAmount => ({
    period: bar,
    amount: sum(records.filter((record) => inPeriod(bar, record.day))),
    ahead: sumDue(ahead.filter((payment) => inPeriod(bar, payment.due))),
  });
  if (period.kind !== "all") {
    const last = period.kind === "month" ? lastOfStretch(period.month, today) : period.year + "-12";
    return Array.from({ length: 12 }, (_, i) => barOf({ kind: "month", month: addToMonth(last, i - 11) }));
  }
  const days = datedDays(records);
  if (days.length === 0) return [];
  const first = Number(days[0].slice(0, 4));
  const last = Math.max(Number(today.slice(0, 4)), Number(days[days.length - 1].slice(0, 4)));
  return Array.from({ length: last - first + 1 }, (_, i) => barOf({ kind: "year", year: String(first + i) }));
}

/** The last month of the stretch of twelve, counted back from today's, that `month` is in. */
function lastOfStretch(month: string, today: string): string {
  const thisMonth = today.slice(0, 7);
  const back = Math.max(0, monthsBetween(month, thisMonth) - 1);
  return addToMonth(thisMonth, -12 * Math.floor(back / 12));
}

/** The months ("YYYY-MM") of the dated records. */
function monthsOf(records: readonly ExpenseRecord[]): string[] {
  return records.flatMap((record) => (record.day ? [record.day.slice(0, 7)] : []));
}

function datedDays(records: readonly ExpenseRecord[]): string[] {
  return records.flatMap((record) => (record.day ? [record.day] : [])).sort();
}

/**
 * The usual month is only told once the expenses span this many months, and
 * money went in at least two of them: one big purchase is not a habit.
 */
export const MIN_HISTORY = 3;

/** The usual spending per month. */
export interface Pace {
  amount: number;
  /** How many months it averages: the last twelve, or fewer when the first expense is more recent. */
  months: number;
}

/**
 * What went in the twelve months up to today's, spread over those of them since
 * the first expense. Undefined until the expenses span `MIN_HISTORY` months.
 */
export function monthlyPace(records: readonly ExpenseRecord[], today: string): Pace | undefined {
  const first = datedDays(records)[0];
  const thisMonth = today.slice(0, 7);
  if (!first || monthsBetween(first.slice(0, 7), thisMonth) < MIN_HISTORY) return undefined;
  const since = addToMonth(thisMonth, -11);
  const months = Math.min(12, monthsBetween(first.slice(0, 7), thisMonth));
  const recent = records.filter((record) => record.day && record.day.slice(0, 7) >= since && record.day.slice(0, 7) <= thisMonth);
  if (new Set(monthsOf(recent)).size < 2) return undefined;
  return { amount: sum(recent) / months, months };
}

/**
 * What the year of `today` will likely end at: what it already holds (some of
 * it may be dated ahead), the recurring costs still due in it (`ahead`), and
 * the usual month of everything else (`pace`) for each month after today's
 * and after the last one with such an expense.
 */
export function yearEnd(records: readonly ExpenseRecord[], today: string, pace: number, ahead: readonly DuePayment[]): number {
  const year = today.slice(0, 4);
  const ofYear = records.filter((record) => record.day && record.day.startsWith(year + "-"));
  const variable = ofYear.filter((record) => !record.recurring);
  const last = Math.max(Number(today.slice(5, 7)), ...monthsOf(variable).map((month) => Number(month.slice(5, 7))));
  return sum(ofYear) + sumDue(ahead.filter((payment) => payment.due.startsWith(year + "-"))) + pace * (12 - last);
}

// --- by category

export interface CategoryAmount {
  on: SpentOn;
  amount: number;
}

/**
 * The money by what it was spent on, the biggest first: the modifications by
 * their category (spellings of one category count together), running costs by their kind.
 */
export function byCategory(records: readonly ExpenseRecord[]): CategoryAmount[] {
  const categoryOf = (record: ExpenseRecord) => (record.on.kind === "category" ? record.on.name : "");
  const ofMods = groupByName(
    records.filter((record) => record.on.kind === "category"),
    categoryOf,
  ).map(({ name, items }): CategoryAmount => ({ on: { kind: "category", name }, amount: sum(items) }));
  const ofCosts = COST_TYPES.map((type): CategoryAmount => ({
    on: { kind: "cost", type },
    amount: sum(records.filter((record) => record.on.kind === "cost" && record.on.type === type)),
  }));
  return [...ofMods, ...ofCosts].filter((each) => each.amount !== 0).sort((a, b) => b.amount - a.amount);
}

// --- planned against actual

/** A modification that left Planned with an expected cost, and what it really cost. */
export interface EstimateRow {
  mod: Mod;
  estimate: number;
  actual: number;
}

export interface Estimates {
  /** The biggest differences first, either way. */
  rows: EstimateRow[];
  estimated: number;
  actual: number;
  /** How far the actual total is from the expected one (0.12 = 12% above); undefined with nothing compared. */
  change?: number;
}

/** How modifications bought or installed compare with what was expected of them, where both are known (a cost of zero is not typed in yet). */
export function compareEstimates(mods: readonly Mod[]): Estimates {
  const rows = mods
    .flatMap((mod) =>
      mod.status !== "planned" && mod.estimate !== undefined && modTotal(mod) > 0
        ? [{ mod, estimate: mod.estimate, actual: modTotal(mod) }]
        : [],
    )
    .sort((a, b) => Math.abs(b.actual - b.estimate) - Math.abs(a.actual - a.estimate));
  const estimated = rows.reduce((t, row) => t + row.estimate, 0);
  const actual = rows.reduce((t, row) => t + row.actual, 0);
  // every kept estimate is more than zero, so a total with rows is too
  return { rows, estimated, actual, change: rows.length > 0 ? versusEstimate(actual, estimated).ratio : undefined };
}

/** How many compared modifications it takes before their average says something. */
const MIN_COMPARED = 3;

/** Actual over expected (1.1 = 10% more than planned), once enough modifications were compared. */
export function overrun(estimates: Estimates): number | undefined {
  if (estimates.rows.length < MIN_COMPARED || estimates.estimated <= 0) return undefined;
  return estimates.actual / estimates.estimated;
}

// --- what is still planned

export interface Backlog {
  /** The planned modifications' expenses as they stand. */
  planned: number;
  /** The same, corrected by how far real costs usually land from the plan. */
  likely: number;
  /** At `perMonth`, the month ("YYYY-MM") by which all of it would be paid. */
  until?: string;
  perMonth?: number;
}

/** Further off than this, a date for paying the planned list off says nothing useful. */
const BACKLOG_HORIZON_MONTHS = 60;

export function backlogOf(mods: readonly Mod[], ratio: number | undefined, perMonth: number | undefined, today: string): Backlog {
  const planned = mods.filter((mod) => mod.status === "planned").reduce((t, mod) => t + modTotal(mod), 0);
  const likely = planned * (ratio === undefined ? 1 : ratio);
  if (likely <= 0 || perMonth === undefined || perMonth <= 0) return { planned, likely };
  const months = Math.ceil(likely / perMonth);
  if (months > BACKLOG_HORIZON_MONTHS) return { planned, likely };
  return { planned, likely, perMonth, until: addToMonth(today.slice(0, 7), months) };
}

// --- what the numbers say

/** A month this many times the usual one stands out. */
const ABOVE_USUAL = 1.5;
/** Within this far of the plan, costs count as "as planned". */
const ON_PLAN = 0.05;
/** A category stands out with this big a share of the period's money, and at least twice the next one. */
const TOP_SHARE = 0.4;
/** A category whose real costs run this far above the plan stands out. */
const CATEGORY_OVERRUN = 1.15;

/** Something the numbers say about the money, in the order it matters. (How the period stands against the budget is shown on its own.) */
export type Insight =
  | { kind: "aboveUsual"; period: Period; times: number }
  | { kind: "yearEnd"; year: string; projected: number; yearBudget?: number }
  | { kind: "running"; perMonth: number; overBudget: boolean }
  | { kind: "topCategory"; period: Period; on: SpentOn; share: number }
  | { kind: "estimates"; ratio: number; count: number; verdict: "over" | "under" | "onPlan" }
  | { kind: "categoryOverrun"; category: string; ratio: number }
  | { kind: "backlog"; likely: number; until: string; perMonth: number; byBudget: boolean }
  | { kind: "undated"; count: number; amount: number };

/** How far ahead the upcoming payments are listed, in days. */
const UPCOMING_DAYS = 60;

/** Everything the expenses screen shows for one car or all of them over a period. */
export interface ExpenseSummary {
  /** The period's records, the newest first. */
  records: ExpenseRecord[];
  /** How many of them took money: a payment marked as not made is listed, but is no expense. */
  count: number;
  total: number;
  /** The budget over the period, when there is one for it. */
  budget?: number;
  /** The usual month, everything counted. */
  pace?: Pace;
  /** What keeping the cars takes per month: running costs, one-off ones at their usual pace and the recurring ones due in the next twelve months. */
  running: number;
  bars: PeriodAmount[];
  /** The budget each bar is held against, when there is one. */
  barBudget?: number;
  /** The day of the first dated expense: there is nothing to go back to before it. */
  firstDay?: string;
  categories: CategoryAmount[];
  /** The recurring costs' payments due soon, the soonest first. */
  upcoming: DuePayment[];
  estimates: Estimates;
  backlog: Backlog;
  insights: Insight[];
}

/**
 * Adds up `spending` over `period`. `monthlyBudget` is left out where no budget
 * applies (the budget is for the whole garage, not one of several cars).
 */
export function summarizeExpenses(spending: Spending, period: Period, today: string, monthlyBudget?: number): ExpenseSummary {
  const all = expenseRecords(spending, today);
  const records = all.filter((record) => inPeriod(period, record.day));
  const total = sum(records);
  const pace = monthlyPace(all, today);
  const variable = all.filter((record) => !record.recurring);
  const variablePace = monthlyPace(variable, today);
  const thisYear = today.slice(0, 4);
  const aheadThisYear = upcoming(spending, today, thisYear + "-12-31");
  const inAYear = addToMonth(today.slice(0, 7), 12) + today.slice(7);
  const yearAhead = upcoming(spending, today, inAYear);
  const oneOffPace = monthlyPace(
    variable.filter((record) => record.source.kind === "cost"),
    today,
  );
  // what the recurring costs take in the next twelve months: their due payments, and those already settled ahead of time
  const settledAhead = spending.costs.filter(
    (cost) => cost.recurringId !== undefined && cost.due && cost.due > today && cost.due <= inAYear,
  );
  const running = (oneOffPace ? oneOffPace.amount : 0) + (sumDue(yearAhead) + sum(settledAhead)) / 12;
  const modPace = monthlyPace(
    variable.filter((record) => record.source.kind === "mod"),
    today,
  );
  const estimates = compareEstimates(spending.mods);
  const ratio = overrun(estimates);
  const forMods = monthlyBudget === undefined ? modPace && modPace.amount : monthlyBudget - running;
  const backlog = backlogOf(spending.mods, ratio, forMods, today);
  const categories = byCategory(records);
  const bars = barsFor(period, all, aheadThisYear, today);

  const insights: Insight[] = [];
  const variableTotal = sum(records.filter((record) => !record.recurring));
  if (variablePace && variablePace.amount > 0 && isRecentMonth(period, today) && variableTotal >= ABOVE_USUAL * variablePace.amount) {
    insights.push({ kind: "aboveUsual", period, times: variableTotal / variablePace.amount });
  }
  if ((variablePace || aheadThisYear.length > 0) && (period.kind === "all" || (period.kind === "year" && period.year === thisYear))) {
    const yearBudget = monthlyBudget === undefined ? undefined : monthlyBudget * 12;
    const usual = variablePace ? variablePace.amount : 0;
    insights.push({ kind: "yearEnd", year: thisYear, projected: yearEnd(all, today, usual, aheadThisYear), yearBudget });
  }
  if (running > 0)
    insights.push({ kind: "running", perMonth: running, overBudget: monthlyBudget !== undefined && running >= monthlyBudget });
  const top = topCategory(categories);
  if (top) insights.push({ kind: "topCategory", period, ...top });
  if (ratio !== undefined) insights.push({ kind: "estimates", ratio, count: estimates.rows.length, verdict: verdictOf(ratio) });
  const overrunCategory = worstCategory(estimates.rows);
  if (overrunCategory) insights.push({ kind: "categoryOverrun", ...overrunCategory });
  if (backlog.until !== undefined && backlog.perMonth !== undefined) {
    insights.push({
      kind: "backlog",
      likely: backlog.likely,
      until: backlog.until,
      perMonth: backlog.perMonth,
      byBudget: monthlyBudget !== undefined,
    });
  }
  const undated = all.filter((record) => !record.day);
  if (period.kind !== "all" && undated.length > 0) insights.push({ kind: "undated", count: undated.length, amount: sum(undated) });

  return {
    records,
    count: records.filter((record) => record.amount !== 0).length,
    total,
    budget: monthlyBudget === undefined ? undefined : budgetFor(period, monthlyBudget),
    pace,
    running,
    bars,
    barBudget: monthlyBudget === undefined || bars.length === 0 ? undefined : budgetFor(bars[0].period, monthlyBudget),
    firstDay: datedDays(all)[0],
    categories,
    upcoming: upcoming(spending, today, addDays(today, UPCOMING_DAYS)),
    estimates,
    backlog,
    insights,
  };
}

/** A month of the last twelve: the usual month says something about those only. */
function isRecentMonth(period: Period, today: string): boolean {
  const thisMonth = today.slice(0, 7);
  return period.kind === "month" && period.month <= thisMonth && period.month >= addToMonth(thisMonth, -11);
}

/** What clearly took most of the money: a big share, and at least twice the next one. Refunds don't count. */
function topCategory(categories: readonly CategoryAmount[]): { on: SpentOn; share: number } | undefined {
  const spent = categories.filter((each) => each.amount > 0);
  const [top, second] = spent;
  const total = spent.reduce((t, each) => t + each.amount, 0);
  if (!top || !second || top.amount / total < TOP_SHARE || top.amount < 2 * second.amount) return undefined;
  return { on: top.on, share: top.amount / total };
}

function verdictOf(ratio: number): "over" | "under" | "onPlan" {
  if (ratio >= 1 + ON_PLAN) return "over";
  if (ratio <= 1 - ON_PLAN) return "under";
  return "onPlan";
}

/** The named category whose real costs ran furthest above the plan, over at least two modifications. */
function worstCategory(rows: readonly EstimateRow[]): { category: string; ratio: number } | undefined {
  let worst: { category: string; ratio: number } | undefined;
  for (const { name, items } of groupByName(rows, (row) => row.mod.category)) {
    const estimated = items.reduce((t, row) => t + row.estimate, 0);
    if (!name || items.length < 2 || estimated <= 0) continue;
    const ratio = items.reduce((t, row) => t + row.actual, 0) / estimated;
    if (ratio >= CATEGORY_OVERRUN && (!worst || ratio > worst.ratio)) worst = { category: name, ratio };
  }
  return worst;
}
