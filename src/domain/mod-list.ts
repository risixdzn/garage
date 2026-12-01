// Narrowing down and ordering a car's list of modifications.
import { MOD_PRIORITIES, modTotal, type Mod, type ModPriority, type ModStatus } from "./mod";
import { knownName, nameKey, uniqueNames } from "./terms";

export const MOD_SORTS = ["newest", "priority", "cost", "name"] as const;
export type ModSort = (typeof MOD_SORTS)[number];

/** How the list is shown. A filter that is left out lets everything through. */
export interface ModListView {
  status?: ModStatus;
  category?: string;
  priority?: ModPriority;
  sort: ModSort;
}

export const DEFAULT_VIEW: ModListView = { sort: "newest" };

export function isModSort(value: unknown): value is ModSort {
  return MOD_SORTS.includes(value as ModSort);
}

/** The categories in use on these modifications, each once, in alphabetical order. */
export function categoriesOf(mods: readonly Mod[], locale: string): string[] {
  return uniqueNames(mods.map((mod) => mod.category)).sort((a, b) => a.localeCompare(b, locale));
}

/**
 * The view with its category as `categories` (the ones in use) spell it, and
 * without it when no modification has that category anymore (the last one in
 * it was edited or deleted), so the list doesn't stay empty for no visible reason.
 */
export function withKnownCategory(view: ModListView, categories: readonly string[]): ModListView {
  if (view.category === undefined) return view;
  const category = knownName(categories, view.category);
  return category === view.category ? view : { ...view, category };
}

/** Whether the view's filters let a modification through. */
export function matchesView(mod: Pick<Mod, "status" | "category" | "priority">, view: ModListView): boolean {
  return (
    (view.status === undefined || mod.status === view.status) &&
    (view.priority === undefined || mod.priority === view.priority) &&
    (view.category === undefined || nameKey(mod.category) === nameKey(view.category))
  );
}

/** The same order with every filter off. */
export function withoutFilters(view: ModListView): ModListView {
  return { sort: view.sort };
}

/**
 * The view after the list changed from `before` to `after`: with its filters
 * off when they would hide a modification that just arrived, so that what was
 * just added is always seen; the same view otherwise (edits and deletions
 * leave the filters alone).
 */
export function revealNew(view: ModListView, before: readonly Mod[], after: readonly Mod[]): ModListView {
  const known = new Set(before.map((mod) => mod.id));
  return after.some((mod) => !known.has(mod.id) && !matchesView(mod, view)) ? withoutFilters(view) : view;
}

/** Whether the category or priority filter is on (the step filter has its own row of chips). */
export function hasExtraFilters(view: ModListView): boolean {
  return view.category !== undefined || view.priority !== undefined;
}

/** The modifications the view lets through, in its order. */
export function applyView(mods: readonly Mod[], view: ModListView, locale: string): Mod[] {
  return mods.filter((mod) => matchesView(mod, view)).sort(ORDERS[view.sort](locale));
}

type Order = (a: Mod, b: Mod) => number;

const newestFirst: Order = (a, b) => b.createdAt - a.createdAt || b.id - a.id;
const rank = (mod: Mod) => MOD_PRIORITIES.indexOf(mod.priority);
const isDone = (mod: Mod) => Number(mod.status === "installed");

/** Each order falls back to newest first, so equal modifications don't jump around. */
const ORDERS: Record<ModSort, (locale: string) => Order> = {
  newest: () => newestFirst,
  // priority is about what to do next: what is already installed goes last
  priority: () => (a, b) => isDone(a) - isDone(b) || rank(b) - rank(a) || newestFirst(a, b),
  cost: () => (a, b) => modTotal(b) - modTotal(a) || newestFirst(a, b),
  name: (locale) => (a, b) => a.name.localeCompare(b.name, locale, { sensitivity: "base", numeric: true }) || newestFirst(a, b),
};
