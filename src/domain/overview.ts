// What a car's modifications add up to, at a glance: the money, what is
// waiting, what comes next, and what the numbers suggest doing.
import type { DuePayment } from "./costs";
import { dayNumber } from "./mileage";
import type { MileageSignals, ServiceOutlook } from "./mileage";
import { MOD_PRIORITIES, countByStatus, modTotal, spending, type Mod, type ModStatus } from "./mod";
import { needsOf, stillToDo } from "./dependencies";
import { paidOn } from "./expenses";
import { groupByName } from "./terms";

/** How far back "lately" reaches, in days. */
const LATELY_DAYS = 365;

/** Spending on one category of modifications. */
export interface CategorySpending {
  /** "" for the modifications without a category. */
  category: string;
  spent: number;
  planned: number;
}

/** A needed modification that is a step behind the one that needs it. */
export interface Waiting {
  mod: Mod;
  need: Mod;
  toDo: "buy" | "install";
}

export interface ModsOverview {
  counts: Record<ModStatus, number>;
  spent: number;
  planned: number;
  /** Spent in the last year, by the day each modification was bought (or installed, when that is the only date). */
  spentLately: number;
  /** Bought, not installed yet: parts on the shelf, the ones bought first first, undated ones last. */
  onShelf: Mod[];
  onShelfCost: number;
  /** Planned, the most pressing first: by priority, then the cheapest to get done. */
  nextUp: Mod[];
  /** Needs that are a step behind, each once. */
  waiting: Waiting[];
  /** Spending by category, the biggest first; categories with nothing spent or planned are left out. */
  byCategory: CategorySpending[];
}

export function modsOverview(mods: readonly Mod[], today: string): ModsOverview {
  const { spent, planned } = spending(mods);
  const onShelf = mods.filter((mod) => mod.status === "bought").sort(byBoughtDay);
  const rank = (mod: Mod) => MOD_PRIORITIES.indexOf(mod.priority);
  const nextUp = mods.filter((mod) => mod.status === "planned").sort((a, b) => rank(b) - rank(a) || modTotal(a) - modTotal(b));
  const since = dayNumber(today) - LATELY_DAYS;
  return {
    counts: countByStatus(mods),
    spent,
    planned,
    spentLately: mods.filter((mod) => mod.status !== "planned" && paidLately(mod, since)).reduce((sum, mod) => sum + modTotal(mod), 0),
    onShelf,
    onShelfCost: onShelf.reduce((sum, mod) => sum + modTotal(mod), 0),
    nextUp,
    waiting: mods.flatMap((mod) =>
      needsOf(mod, mods).flatMap((need) => {
        const toDo = stillToDo(need, mod);
        return toDo ? [{ mod, need, toDo }] : [];
      }),
    ),
    byCategory: spendingByCategory(mods),
  };
}

/** The numbers of an overview that add up across cars. */
export type ModsTotals = Pick<ModsOverview, "counts" | "spent" | "planned" | "spentLately" | "onShelf" | "onShelfCost">;

/** The numbers of several overviews (one per car) added up. */
export function overviewTotals(overviews: readonly ModsOverview[]): ModsTotals {
  const sum = (of: (overview: ModsOverview) => number) => overviews.reduce((total, overview) => total + of(overview), 0);
  return {
    counts: { planned: sum((o) => o.counts.planned), bought: sum((o) => o.counts.bought), installed: sum((o) => o.counts.installed) },
    spent: sum((o) => o.spent),
    planned: sum((o) => o.planned),
    spentLately: sum((o) => o.spentLately),
    onShelf: overviews.flatMap((o) => o.onShelf),
    onShelfCost: sum((o) => o.onShelfCost),
  };
}

function byBoughtDay(a: Mod, b: Mod): number {
  if (!a.dates.bought) return b.dates.bought ? 1 : 0;
  if (!b.dates.bought) return -1;
  return a.dates.bought.localeCompare(b.dates.bought);
}

/** Whether the money went since day `since`: when it was bought, or installed if that is all that is known. */
function paidLately(mod: Mod, since: number): boolean {
  const day = paidOn(mod);
  return day !== undefined && dayNumber(day) >= since;
}

function spendingByCategory(mods: readonly Mod[]): CategorySpending[] {
  return groupByName(mods, (mod) => mod.category)
    .map(({ name, items }) => ({ category: name, ...spending(items) }))
    .filter((each) => each.spent > 0 || each.planned > 0)
    .sort((a, b) => b.spent + b.planned - (a.spent + a.planned));
}

/** Something the numbers say is worth doing. Each kind at most once per car. */
export type Suggestion =
  | { kind: "service"; state: "soon" | "overdue"; outlook: ServiceOutlook }
  | { kind: "reading"; daysSince: number }
  | { kind: "waiting"; waiting: Waiting }
  | { kind: "onShelf"; mods: Mod[]; cost: number }
  | { kind: "nextUp"; mod: Mod }
  | { kind: "firstReading" }
  | { kind: "firstService" };

export interface CarSignals {
  overview: ModsOverview;
  /** Absent while the mileage is still being read. */
  mileage?: MileageSignals;
}

/** The kinds in the order they press, the most pressing first. */
const URGENCY: Suggestion["kind"][] = ["service", "reading", "waiting", "onShelf", "nextUp", "firstReading", "firstService"];

/** Lower presses more; an overdue service presses more than one coming soon. */
function urgency(suggestion: Suggestion): number {
  return URGENCY.indexOf(suggestion.kind) * 2 + (suggestion.kind === "service" && suggestion.state === "soon" ? 1 : 0);
}

/** Everything the car's numbers suggest, the most pressing first. */
function allSuggestions(signals: CarSignals): Suggestion[] {
  const { overview, mileage } = signals;
  const all: Suggestion[] = [];
  if (overview.waiting.length > 0) all.push({ kind: "waiting", waiting: overview.waiting[0] });
  if (overview.onShelf.length > 0) all.push({ kind: "onShelf", mods: overview.onShelf, cost: overview.onShelfCost });
  if (overview.nextUp.length > 0) all.push({ kind: "nextUp", mod: overview.nextUp[0] });
  if (mileage) {
    const { reminder, outlook } = mileage;
    if (outlook && (outlook.state === "soon" || outlook.state === "overdue")) all.push({ kind: "service", state: outlook.state, outlook });
    if (reminder.due) all.push({ kind: "reading", daysSince: reminder.daysSince });
    if (reminder.daysSince === undefined) all.push({ kind: "firstReading" });
    else if (!outlook) all.push({ kind: "firstService" });
  }
  return all.sort((a, b) => urgency(a) - urgency(b));
}

/** A few suggestions for one car, the most pressing first. */
export function suggestions(signals: CarSignals, limit = 4): Suggestion[] {
  return allSuggestions(signals).slice(0, limit);
}

/** A suggestion about one car of the garage; `entry` is the car's entry it came from. */
interface CarSuggestion<T> {
  kind: "suggestion";
  entry: T;
  suggestion: Suggestion;
}

/** Something the garage wants looked at: a suggestion about a car, or a recurring payment about to be due. */
export type Attention<T> = CarSuggestion<T> | { kind: "payment"; payment: DuePayment };

/**
 * The things to look at across the garage, the most pressing first whichever
 * car it is about: the services, then the `payments` about to be due (in the
 * order given), then everything else the numbers suggest.
 */
export function garageAttention<T extends { signals: CarSignals }>(entries: readonly T[], payments: readonly DuePayment[]): Attention<T>[] {
  const suggested = entries
    .flatMap((entry) => allSuggestions(entry.signals).map((suggestion): CarSuggestion<T> => ({ kind: "suggestion", entry, suggestion })))
    .sort((a, b) => urgency(a.suggestion) - urgency(b.suggestion));
  const services = suggested.filter((item) => item.suggestion.kind === "service");
  const rest = suggested.filter((item) => item.suggestion.kind !== "service");
  const due = payments.map((payment): Attention<T> => ({ kind: "payment", payment }));
  return [...services, ...due, ...rest];
}
