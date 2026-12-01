import { useLiveQuery } from "dexie-react-hooks";
import { neededBy } from "@/domain/dependencies";
import { estimateOnLeavingPlan, type Mod, type ModDraft } from "@/domain/mod";
import type { ReadingDraft } from "@/domain/mileage";
import type { PhotoDraft } from "@/domain/photo";
import { termsOfMod } from "@/domain/terms";
import { moveTo, nextStatus } from "@/domain/timeline";
import { db } from "./db";
import { setLinkedReading } from "./mileage";
import { addPhotos, deletePhotos } from "./photos";
import { rememberTerms } from "./terms";

/** Photos to add to and remove from a modification when it is saved. */
export interface PhotoChanges {
  add: PhotoDraft[];
  remove: number[];
}

export const NO_PHOTO_CHANGES: PhotoChanges = { add: [], remove: [] };

/** Everything saved along with a modification besides its own fields. */
export interface ModExtras {
  photos: PhotoChanges;
  /** The odometer when it was installed; null for none, undefined to leave it as it is. */
  installReading?: ReadingDraft | null;
}

export const NO_EXTRAS: ModExtras = { photos: NO_PHOTO_CHANGES };

/**
 * Adds a modification to the car, or updates an existing one when `id` is
 * given, along with its photos and install reading. Its brand, category and
 * labels go on the lists of remembered names. Returns its id.
 */
export function saveMod(carId: number, id: number | undefined, draft: ModDraft, extras = NO_EXTRAS, d = db): Promise<number> {
  const { photos, installReading } = extras;
  return d.transaction("rw", [d.mods, d.photos, d.cars, d.readings, d.terms, d.deleted], async () => {
    const now = Date.now();
    let modId = id;
    if (modId === undefined) modId = await d.mods.add({ ...draft, carId, createdAt: now, updatedAt: now });
    else if (!(await d.mods.get(modId)))
      return modId; // deleted meanwhile: nothing to update, no photos to orphan
    else await d.mods.update(modId, { ...draft, updatedAt: now });
    await rememberTerms(termsOfMod(draft), d);
    if (photos.remove.length > 0) await deletePhotos(photos.remove, d);
    if (photos.add.length > 0) await addPhotos(carId, modId, photos.add, d);
    if (installReading !== undefined) await setLinkedReading(carId, { modId }, installReading, d);
    return modId;
  });
}

/** A modification to add along with others: besides the ones on the car it already needs (`draft.dependsOn`), it can need others of the same batch, given by their position in it. */
export interface ModToAdd {
  draft: ModDraft;
  needsAdded: number[];
}

/**
 * Adds several modifications to the car at once: all of them, or none if
 * anything fails. The list shows them in the order given. Returns their ids.
 */
export function addMods(carId: number, mods: readonly ModToAdd[], d = db): Promise<number[]> {
  return d.transaction("rw", d.mods, d.terms, async () => {
    const now = Date.now();
    // The list is newest first: a tick apart from the last one back, it shows them in the
    // order given, here and on a device that gets them from a takeout.
    const rows = mods.map(({ draft }, i) => ({ ...draft, carId, createdAt: now + mods.length - 1 - i, updatedAt: now }));
    const ids = await d.mods.bulkAdd(rows, { allKeys: true });
    for (const [i, { draft, needsAdded }] of mods.entries()) {
      if (needsAdded.length > 0) await d.mods.update(ids[i], { dependsOn: [...draft.dependsOn, ...needsAdded.map((at) => ids[at])] });
    }
    await rememberTerms(
      mods.flatMap(({ draft }) => termsOfMod(draft)),
      d,
    );
    return ids;
  });
}

/** Deletes a modification together with its photos and install reading; the ones that needed it stop needing it. */
export function deleteMod(id: number, d = db): Promise<void> {
  return d.transaction("rw", [d.mods, d.photos, d.cars, d.readings, d.deleted], async () => {
    const mod = await d.mods.get(id);
    if (!mod) return;
    for (const other of neededBy(mod, await d.mods.where("carId").equals(mod.carId).toArray())) {
      await d.mods.update(other.id, { dependsOn: other.dependsOn.filter((needed) => needed !== id) });
    }
    await d.readings.where("modId").equals(id).delete();
    const photoIds = await d.photos.where("modId").equals(id).primaryKeys();
    await deletePhotos(photoIds, d);
    await d.mods.delete(id);
  });
}

/**
 * Moves a modification on to its next step, reached on `day`; `km`, when it
 * becomes installed, is the odometer then. Leaving Planned, it keeps what it
 * was planned to cost as its estimate. Nothing happens once it is installed.
 */
export function advanceMod(mod: Mod, day: string, km?: number, d = db): Promise<void> {
  return d.transaction("rw", d.mods, d.readings, async () => {
    const next = nextStatus(mod.status);
    if (!next) return;
    const updated = await d.mods.update(mod.id, {
      status: next,
      dates: moveTo(mod.dates, next, day),
      estimate: estimateOnLeavingPlan(mod),
      updatedAt: Date.now(),
    });
    if (updated === 0) return; // deleted meanwhile: no reading to orphan
    if (next === "installed" && km !== undefined) await setLinkedReading(mod.carId, { modId: mod.id }, { date: day, km }, d);
  });
}

/** Every modification of every car; undefined while loading. */
export function useAllMods(): Mod[] | undefined {
  return useLiveQuery(() => db.mods.toArray(), []);
}

/** A car's modifications, newest first; undefined while loading. */
export function useCarMods(carId: number): Mod[] | undefined {
  return useLiveQuery(() => db.mods.where("carId").equals(carId).reverse().sortBy("createdAt"), [carId]);
}

/** How many modifications there are across all cars; undefined while loading. */
export function useModCount(): number | undefined {
  return useLiveQuery(() => db.mods.count(), []);
}
