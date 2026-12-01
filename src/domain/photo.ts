// A photo of a car or of one of its modifications, kept on the phone.

export interface Photo {
  id: number;
  carId: number;
  /** The modification it belongs to; absent for a photo of the car itself. */
  modId?: number;
  /** The picture, shrunk to a size that looks good on a phone. */
  full: Blob;
  /** A small copy for lists and grids. */
  thumb: Blob;
  width: number;
  height: number;
  createdAt: number;
}

/** A photo that has been shrunk and is ready to store. */
export type PhotoDraft = Pick<Photo, "full" | "thumb" | "width" | "height">;

/** The photo that stands for a car: the one chosen as cover, or its first photo. */
export function coverOf(car: { coverPhotoId?: number }, photos: Photo[]): Photo | undefined {
  const chosen = car.coverPhotoId === undefined ? undefined : photos.find((photo) => photo.id === car.coverPhotoId);
  if (chosen) return chosen;
  return photos.reduce<Photo | undefined>((first, photo) => (!first || photo.createdAt < first.createdAt ? photo : first), undefined);
}

/** Bytes these photos take up on the phone. */
export function photoBytes(photos: Pick<Photo, "full" | "thumb">[]): number {
  return photos.reduce((sum, photo) => sum + photo.full.size + photo.thumb.size, 0);
}
