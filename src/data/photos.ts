import { useLiveQuery } from "dexie-react-hooks";
import type { Photo, PhotoDraft } from "@/domain/photo";
import { db } from "./db";

/** Stores photos of a car, or of one of its modifications when `modId` is given. */
export async function addPhotos(carId: number, modId: number | undefined, drafts: PhotoDraft[], d = db): Promise<void> {
  const createdAt = Date.now();
  // a tick apart, so the order they were added in is kept
  await d.photos.bulkAdd(drafts.map((draft, i) => ({ ...draft, carId, modId, createdAt: createdAt + i })));
}

/** Deletes photos. A car whose chosen cover was among them loses the choice (its first photo then stands in). */
export function deletePhotos(ids: number[], d = db): Promise<void> {
  return d.transaction("rw", d.photos, d.cars, d.deleted, async () => {
    const photos = await d.photos.bulkGet(ids);
    for (const photo of photos) {
      if (!photo) continue;
      const car = await d.cars.get(photo.carId);
      if (car?.coverPhotoId === photo.id) await d.cars.update(car.id, { coverPhotoId: undefined });
    }
    await d.photos.bulkDelete(ids);
  });
}

export function setCoverPhoto(carId: number, photoId: number, d = db): Promise<number> {
  return d.cars.update(carId, { coverPhotoId: photoId });
}

/** A car's photos, oldest first; undefined while loading. */
export function useCarPhotos(carId: number): Photo[] | undefined {
  return useLiveQuery(() => db.photos.where("carId").equals(carId).sortBy("createdAt"), [carId]);
}

/** Every photo of every car; undefined while loading. */
export function useAllPhotos(): Photo[] | undefined {
  return useLiveQuery(() => db.photos.toArray(), []);
}
