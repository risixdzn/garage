import { dayOf } from "@/domain/dates";
import type { Car } from "@/domain/car";
import { isModPriority, isModStatus, type Mod } from "@/domain/mod";
import { termsOfCar, termsOfMod, toTerms, type TermDraft, type TermEntry } from "@/domain/terms";

/**
 * A modification as it may sit in storage. The first version of the app wrote
 * one `price` and no dates or expenses (a copy of it still open somewhere can
 * keep doing so), and before version 5 there was no brand, category, priority
 * or list of needed modifications. Keys and times are always there.
 */
export type StoredMod = Pick<Mod, "id" | "carId" | "createdAt" | "updatedAt"> &
  Partial<Omit<Mod, "status" | "priority" | "estimate">> & {
    status?: unknown;
    priority?: unknown;
    estimate?: unknown;
    price?: unknown;
  };

/**
 * A stored modification in the shape this version expects: anything missing is
 * filled in from what is there, and an old `price` becomes an expense. An
 * estimate is kept only when it is an amount.
 */
export function normalizeStoredMod(stored: StoredMod): Mod {
  const { price, status: storedStatus, priority, estimate, ...rest } = stored;
  const status = isModStatus(storedStatus) ? storedStatus : "planned";
  const mod: Mod = {
    ...rest,
    status,
    name: typeof rest.name === "string" ? rest.name : "",
    brand: typeof rest.brand === "string" ? rest.brand : "",
    category: typeof rest.category === "string" ? rest.category : "",
    priority: isModPriority(priority) ? priority : "medium",
    dependsOn: Array.isArray(rest.dependsOn) ? rest.dependsOn : [],
    notes: typeof rest.notes === "string" ? rest.notes : "",
    links: Array.isArray(rest.links) ? rest.links : [],
    dates: rest.dates && typeof rest.dates === "object" ? rest.dates : { [status]: dayOf(lastTouched(stored)) },
    expenses: Array.isArray(rest.expenses) ? rest.expenses : expensesFromPrice(price),
  };
  if (typeof estimate === "number" && Number.isFinite(estimate) && estimate > 0) mod.estimate = estimate;
  return mod;
}

/**
 * The names already typed into cars and modifications, to start the lists of
 * remembered names with (version 5). The modifications changed last come
 * first, so the lists start with what was used most recently.
 */
export function termsToSeed(cars: Car[], mods: Mod[], usedAt: number): TermDraft[] {
  const newestFirst = [...mods].sort((a, b) => b.updatedAt - a.updatedAt);
  return toTerms([...newestFirst.flatMap((mod) => namesIn(mod, termsOfMod)), ...cars.flatMap((car) => namesIn(car, termsOfCar))], usedAt);
}

/**
 * The names in one stored record. Storage can hold a record that lost a field
 * somewhere along the versions: whatever is not text is left out, and a record
 * that cannot be read at all gives no names, because a name missing from a
 * list is nothing next to an upgrade that fails and leaves the app unable to open.
 */
function namesIn<T>(record: T, termsOf: (record: T) => TermEntry[]): TermEntry[] {
  try {
    return termsOf(record).filter((entry) => typeof entry.name === "string");
  } catch {
    return [];
  }
}

/**
 * Modifications added together used to be stored at one same moment, and the
 * list told them apart by the order they were stored in, which another device
 * has no way of knowing. Gives the new time of each one that needs one to be
 * a tick after the one stored before it (version 8): the list stays as it
 * was, and now a takeout carries its order.
 */
export function timesApart(mods: readonly Pick<Mod, "id" | "carId" | "createdAt">[]): Map<number, number> {
  const apart = new Map<number, number>();
  const latest = new Map<number, number>();
  const sound = mods.filter((mod) => typeof mod.createdAt === "number"); // a damaged record is left as it is
  for (const mod of sound.sort((a, b) => a.createdAt - b.createdAt || a.id - b.id)) {
    const before = latest.get(mod.carId);
    const time = before === undefined || mod.createdAt > before ? mod.createdAt : before + 1;
    if (time !== mod.createdAt) apart.set(mod.id, time);
    latest.set(mod.carId, time);
  }
  return apart;
}

/**
 * When the record was last changed; the best guess for the day it reached its
 * current step. Records from the app always have both times; the checks are for
 * a damaged record, which should still open.
 */
function lastTouched(stored: StoredMod): number {
  if (typeof stored.updatedAt === "number") return stored.updatedAt;
  if (typeof stored.createdAt === "number") return stored.createdAt;
  return Date.now();
}

function expensesFromPrice(price: unknown): Mod["expenses"] {
  const amount = typeof price === "string" ? Number(price) : price;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) return [];
  // no label: the app shows "Expense" in whichever language it is in
  return [{ label: "", amount }];
}
