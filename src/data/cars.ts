import { useLiveQuery } from "dexie-react-hooks";
import type { Car, CarDraft } from "@/domain/car";
import { termsOfCar } from "@/domain/terms";
import { db } from "./db";
import { rememberTerms } from "./terms";

/**
 * Adds the car, or replaces an existing one's details when `id` is given (a spec
 * left out of `draft` is removed). Returns the car's id. Editing a car that has
 * been deleted in the meantime changes nothing. The make goes on the list of
 * remembered names.
 */
export function saveCar(id: number | undefined, draft: CarDraft, d = db): Promise<number> {
  return d.transaction("rw", d.cars, d.terms, async () => {
    let carId = id;
    if (carId === undefined) {
      carId = await d.cars.add({ ...draft, createdAt: Date.now() });
    } else {
      const existing = await d.cars.get(carId);
      if (!existing) return carId;
      // what the car form doesn't edit stays as it was
      const { createdAt, coverPhotoId, serviceInterval } = existing;
      await d.cars.put({ ...draft, id: carId, createdAt, coverPhotoId, serviceInterval });
    }
    await rememberTerms(termsOfCar(draft), d);
    return carId;
  });
}

/** Deletes a car together with everything logged for it: modifications, photos, readings, services and running costs. */
export function deleteCar(id: number, d = db): Promise<void> {
  return d.transaction("rw", [d.cars, d.mods, d.photos, d.readings, d.services, d.costs, d.recurring, d.deleted], async () => {
    await d.costs.where("carId").equals(id).delete();
    await d.recurring.where("carId").equals(id).delete();
    await d.readings.where("carId").equals(id).delete();
    await d.services.where("carId").equals(id).delete();
    await d.photos.where("carId").equals(id).delete();
    await d.mods.where("carId").equals(id).delete();
    await d.cars.delete(id);
  });
}

/** All cars, oldest first; undefined while loading. */
export function useCars(): Car[] | undefined {
  return useLiveQuery(() => db.cars.orderBy("createdAt").toArray(), []);
}

/** One car; null when there is no such car, undefined while loading. */
export function useCar(id: number): Car | null | undefined {
  return useLiveQuery(async () => (await db.cars.get(id)) ?? null, [id]);
}

/** How many cars there are; undefined while loading. */
export function useCarCount(): number | undefined {
  return useLiveQuery(() => db.cars.count(), []);
}
