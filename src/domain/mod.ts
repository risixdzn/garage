// A modification: a part or a job on a car, from idea to installed.

/** The steps a modification goes through, in order. */
export const MOD_STATUSES = ["planned", "bought", "installed"] as const;
export type ModStatus = (typeof MOD_STATUSES)[number];

/** How much a modification matters to the person right now. In rising order. */
export const MOD_PRIORITIES = ["low", "medium", "high"] as const;
export type ModPriority = (typeof MOD_PRIORITIES)[number];

export interface ModLink {
  url: string;
  label: string;
}

export interface Expense {
  label: string; // "Part", "Paint", "Installation"…
  amount: number;
}

/** The day (YYYY-MM-DD) each step was reached. A step can be reached without a known date. */
export type StepDates = Partial<Record<ModStatus, string>>;

export interface Mod {
  id: number;
  carId: number;
  name: string;
  /** Who makes the part; empty when not said. */
  brand: string;
  /** The part of the car it belongs to, in the person's words; empty when not said. */
  category: string;
  priority: ModPriority;
  status: ModStatus;
  dates: StepDates;
  expenses: Expense[];
  notes: string;
  links: ModLink[];
  /** Ids of the car's other modifications this one needs (new wheels need new tires). */
  dependsOn: number[];
  /**
   * What it was expected to cost while it was planned, kept when it leaves
   * Planned so the real cost can be compared. More than zero. Absent when not
   * known (added straight as bought or installed, or from before this
   * existed); never set while planned.
   */
  estimate?: number;
  createdAt: number;
  updatedAt: number;
}

/** What the person fills in; the rest is managed by storage. */
export type ModDraft = Omit<Mod, "id" | "carId" | "createdAt" | "updatedAt">;

export function isModStatus(value: unknown): value is ModStatus {
  return MOD_STATUSES.includes(value as ModStatus);
}

export function isModPriority(value: unknown): value is ModPriority {
  return MOD_PRIORITIES.includes(value as ModPriority);
}

export function modTotal(mod: Pick<Mod, "expenses">): number {
  return mod.expenses.reduce((sum, expense) => sum + expense.amount, 0);
}

/**
 * The estimate to keep as the modification moves on from where it is: a
 * planned one takes what its expenses add up to now, the price it was planned
 * at (none if that is nothing); one already past Planned keeps its own.
 */
export function estimateOnLeavingPlan(mod: Pick<Mod, "status" | "expenses" | "estimate">): number | undefined {
  if (mod.status !== "planned") return mod.estimate;
  const total = modTotal(mod);
  return total > 0 ? total : undefined;
}

/** How the real cost compares with the estimate: the difference (positive when above it), to the cent, and that difference as a fraction of the estimate. */
export interface VersusEstimate {
  difference: number;
  ratio: number;
}

/** `estimate` is more than zero, as every kept estimate is. */
export function versusEstimate(actual: number, estimate: number): VersusEstimate {
  const difference = Math.round((actual - estimate) * 100) / 100;
  return { difference, ratio: difference / estimate };
}

/** Money on a car: "spent" is every expense of what is bought or installed, "planned" of what is not bought yet. */
export function spending(mods: readonly Mod[]): { spent: number; planned: number } {
  let spent = 0;
  let planned = 0;
  for (const mod of mods) {
    if (mod.status === "planned") planned += modTotal(mod);
    else spent += modTotal(mod);
  }
  return { spent, planned };
}

export function countByStatus(mods: readonly Mod[]): Record<ModStatus, number> {
  const counts: Record<ModStatus, number> = { planned: 0, bought: 0, installed: 0 };
  for (const mod of mods) counts[mod.status]++;
  return counts;
}

export interface Progress {
  installed: number;
  toDo: number;
}

export const NO_PROGRESS: Readonly<Progress> = Object.freeze({ installed: 0, toDo: 0 });

/** For each car, how many of its modifications are installed and how many are still to do. */
export function progressByCar(mods: readonly Mod[]): Map<number, Progress> {
  const byCar = new Map<number, Progress>();
  for (const mod of mods) {
    const progress = byCar.get(mod.carId) || { ...NO_PROGRESS };
    if (mod.status === "installed") progress.installed++;
    else progress.toDo++;
    byCar.set(mod.carId, progress);
  }
  return byCar;
}
