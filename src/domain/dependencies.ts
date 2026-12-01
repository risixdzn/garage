// One modification can need others: new wheels in a different size need new
// tires. A modification lists the ids of the ones it needs (`dependsOn`); all
// of them belong to the same car. Every function here takes that car's list.
import { modTotal, type Mod } from "./mod";
import { reached } from "./timeline";

/** The modifications `mod` needs, in the order they were picked. One that was deleted since is skipped. */
export function needsOf(mod: Pick<Mod, "dependsOn">, mods: readonly Mod[]): Mod[] {
  return mod.dependsOn.map((id) => mods.find((other) => other.id === id)).filter((other) => other !== undefined);
}

/** The modifications that need `mod`. */
export function neededBy(mod: Pick<Mod, "id">, mods: readonly Mod[]): Mod[] {
  return mods.filter((other) => other.dependsOn.includes(mod.id));
}

/** Everything `mod` needs, directly or through another modification, each once. */
export function allNeeds(mod: Mod, mods: readonly Mod[]): Mod[] {
  const found = new Map<number, Mod>();
  const queue = needsOf(mod, mods);
  for (let next = queue.shift(); next; next = queue.shift()) {
    // a loop in the data would lead back here; each one is visited once
    if (next.id === mod.id || found.has(next.id)) continue;
    found.set(next.id, next);
    queue.push(...needsOf(next, mods));
  }
  return [...found.values()];
}

/**
 * What a modification may be made to need: the car's other modifications,
 * except those that need it themselves, directly or not (that would be a
 * loop). `mod` is absent for one that is being added: nothing needs it yet.
 */
export function canNeed(mod: Mod | undefined, mods: readonly Mod[]): Mod[] {
  if (!mod) return [...mods];
  return mods.filter((other) => other.id !== mod.id && !allNeeds(other, mods).some((need) => need.id === mod.id));
}

/**
 * What is left to do on a needed modification that is a step behind the one
 * that needs it (the wheels are bought, the tires still only planned); nothing
 * when it has kept up.
 */
export function stillToDo(need: Pick<Mod, "status">, mod: Pick<Mod, "status">): "buy" | "install" | undefined {
  if (reached(mod.status, need.status)) return undefined;
  return need.status === "planned" ? "buy" : "install";
}

/** What `mod` costs together with everything it needs. */
export function totalWithNeeds(mod: Mod, mods: readonly Mod[]): number {
  return allNeeds(mod, mods).reduce((sum, need) => sum + modTotal(need), modTotal(mod));
}
