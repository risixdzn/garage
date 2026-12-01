// Names typed before (brands, categories, labels) are remembered, so the next
// form can offer them for a tap instead of having them typed again.
import type { CarDraft } from "./car";
import type { ModDraft } from "./mod";

/** The lists that are kept. Which field feeds which list is at the end of this file. */
export const TERM_KINDS = ["brand", "category", "expenseLabel", "linkLabel", "make"] as const;
export type TermKind = (typeof TERM_KINDS)[number];

/** A name typed into a field of some kind. */
export interface TermEntry {
  kind: TermKind;
  name: string;
}

/** A remembered name. `key` is what makes it the same name however it is spelled. */
export interface Term extends TermEntry {
  id: number;
  key: string;
  usedAt: number;
}

export type TermDraft = Omit<Term, "id">;

/** The names of each list. */
export type SavedNames = Record<TermKind, string[]>;

/** The lists a modification's names are checked against and spelled by. */
export type ModNames = Pick<SavedNames, "brand" | "category" | "expenseLabel" | "linkLabel">;

/** How many names are offered under a field at once. */
const SUGGESTION_LIMIT = 8;

/** The name as it is kept: no spaces around it, single spaces inside. */
export function cleanName(typed: string): string {
  return typed.trim().replace(/\s+/g, " ");
}

/** Two spellings are the same name when only capitals, accents or spacing differ. */
export function nameKey(name: string): string {
  return cleanName(name).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function sameName(a: string, b: string): boolean {
  return nameKey(a) === nameKey(b);
}

/** The one of `names` that `typed` is a spelling of, if any. */
export function knownName(names: readonly string[], typed: string): string | undefined {
  const key = nameKey(typed);
  return names.find((name) => nameKey(name) === key);
}

/**
 * What is typed the way the list already spells it ("suspensao" becomes the
 * saved "Suspensão"), so one name doesn't end up written three ways; a new
 * name is only tidied.
 */
export function spelledAs(names: readonly string[], typed: string): string {
  return knownName(names, typed) ?? cleanName(typed);
}

/** Each name once, in the order given (the first spelling stays), without empty ones. */
export function uniqueNames(names: readonly string[]): string[] {
  const byKey = new Map<string, string>();
  for (const name of names) {
    const key = nameKey(name);
    if (key && !byKey.has(key)) byKey.set(key, cleanName(name));
  }
  return [...byKey.values()];
}

/**
 * Items grouped by a name they carry, one group per name however it is spelled
 * (under its first spelling), and last a group "" for the items without one.
 */
export function groupByName<T>(items: readonly T[], nameOf: (item: T) => string): { name: string; items: T[] }[] {
  const named = uniqueNames(items.map(nameOf)).map((name) => ({ name, items: items.filter((item) => sameName(nameOf(item), name)) }));
  return [...named, { name: "", items: items.filter((item) => !nameKey(nameOf(item))) }];
}

/**
 * The names to offer under a field, at most `limit`: those that contain what is
 * typed so far, the ones starting with it first, otherwise in the order given.
 * Once the field holds one of the names in full, the others are offered again
 * around it, so a tap can swap it for another.
 */
export function suggest(names: readonly string[], typed: string, limit = SUGGESTION_LIMIT): string[] {
  const key = nameKey(typed);
  const all = uniqueNames(names);
  const chosen = knownName(all, typed);
  if (chosen) {
    const first = all.slice(0, limit);
    return first.includes(chosen) ? first : [...first.slice(0, limit - 1), chosen];
  }
  const matches = all.filter((name) => nameKey(name).includes(key));
  const starts = matches.filter((name) => nameKey(name).startsWith(key));
  const others = matches.filter((name) => !nameKey(name).startsWith(key));
  return [...starts, ...others].slice(0, limit);
}

/** Tapping a suggestion fills it in; tapping the chosen one again clears the field. */
export function togglePick(current: string, option: string): string {
  return sameName(current, option) ? "" : option;
}

/** The most recently used first; names used at the same moment stay in the order they were first stored. */
export function recentFirst(terms: readonly Term[]): Term[] {
  return [...terms].sort((a, b) => b.usedAt - a.usedAt || a.id - b.id);
}

/** The names of each list, in the order the terms are given. */
export function namesByKind(terms: readonly Term[]): SavedNames {
  const names: SavedNames = { brand: [], category: [], expenseLabel: [], linkLabel: [], make: [] };
  for (const term of terms) names[term.kind].push(term.name);
  return names;
}

/** The entries as rows to store, each name once per kind (the first spelling stays), all used at `usedAt`. */
export function toTerms(entries: readonly TermEntry[], usedAt: number): TermDraft[] {
  const byKey = new Map<string, TermDraft>();
  for (const { kind, name } of entries) {
    const key = nameKey(name);
    const id = kind + ":" + key;
    if (key && !byKey.has(id)) byKey.set(id, { kind, name: cleanName(name), key, usedAt });
  }
  return [...byKey.values()];
}

/** The names in a modification that go on a list. */
export function termsOfMod(mod: Pick<ModDraft, "brand" | "category" | "expenses" | "links">): TermEntry[] {
  return [
    { kind: "brand", name: mod.brand },
    { kind: "category", name: mod.category },
    ...mod.expenses.map((expense): TermEntry => ({ kind: "expenseLabel", name: expense.label })),
    ...mod.links.map((link): TermEntry => ({ kind: "linkLabel", name: link.label })),
  ];
}

/** The names in a car that go on a list. */
export function termsOfCar(car: Pick<CarDraft, "make">): TermEntry[] {
  return [{ kind: "make", name: car.make }];
}
