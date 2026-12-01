import { useLiveQuery } from "dexie-react-hooks";
import {
  linkField,
  type Reading,
  type ReadingDraft,
  type ReadingLink,
  type Service,
  type ServiceDraft,
  type ServiceInterval,
} from "@/domain/mileage";
import { db } from "./db";

/** Logs an odometer reading, or corrects one when `id` is given. Returns its id. */
export async function saveReading(carId: number, id: number | undefined, draft: ReadingDraft, d = db): Promise<number> {
  if (id === undefined) return d.readings.add({ ...draft, carId, createdAt: Date.now() });
  await d.readings.update(id, { ...draft });
  return id;
}

export function deleteReading(id: number, d = db): Promise<void> {
  return d.transaction("rw", d.readings, d.deleted, () => d.readings.delete(id));
}

/**
 * Sets the reading that goes with a modification, a service or a fuel cost:
 * `draft` adds or updates it, null removes it. The reading is the given car's,
 * also when what it goes with has moved there from another car.
 */
export async function setLinkedReading(carId: number, link: ReadingLink, draft: ReadingDraft | null, d = db): Promise<void> {
  const { field, id } = linkField(link);
  const existing = await d.readings.where(field).equals(id).first();
  if (!draft) {
    if (existing) await d.readings.delete(existing.id);
    return;
  }
  if (existing) await d.readings.update(existing.id, { ...draft, carId });
  else await d.readings.add({ ...draft, ...link, carId, createdAt: Date.now() });
}

/** Logs a service, or corrects one when `id` is given; its odometer, if given, also counts as a reading. Returns its id. */
export function saveService(carId: number, id: number | undefined, draft: ServiceDraft, d = db): Promise<number> {
  return d.transaction("rw", d.services, d.readings, d.deleted, async () => {
    let serviceId = id;
    if (serviceId === undefined) serviceId = await d.services.add({ ...draft, carId, createdAt: Date.now() });
    // an undefined km removes an old one; a service deleted meanwhile gets no orphan reading
    else if ((await d.services.update(serviceId, { ...draft, km: draft.km })) === 0) return serviceId;
    const reading = draft.km === undefined ? null : { date: draft.date, km: draft.km };
    await setLinkedReading(carId, { serviceId }, reading, d);
    return serviceId;
  });
}

/** Deletes a service and the reading logged with it. */
export function deleteService(id: number, d = db): Promise<void> {
  return d.transaction("rw", d.services, d.readings, d.deleted, async () => {
    await d.readings.where("serviceId").equals(id).delete();
    await d.services.delete(id);
  });
}

export async function setServiceInterval(carId: number, interval: ServiceInterval, d = db): Promise<void> {
  await d.cars.update(carId, { serviceInterval: interval });
}

/** A car's readings, in no particular order; undefined while loading. */
export function useCarReadings(carId: number): Reading[] | undefined {
  return useLiveQuery(() => db.readings.where("carId").equals(carId).toArray(), [carId]);
}

/**
 * The readings a typed odometer is checked against: the car's, in no
 * particular order. Undefined while loading, and again while another car's
 * load after `carId` changes (useCarReadings shows the previous car's until then).
 */
export function useReadingsToCheck(carId: number): Reading[] | undefined {
  const loaded = useLiveQuery(async () => ({ carId, readings: await db.readings.where("carId").equals(carId).toArray() }), [carId]);
  return loaded?.carId === carId ? loaded.readings : undefined;
}

/** A car's services, in no particular order; undefined while loading. */
export function useCarServices(carId: number): Service[] | undefined {
  return useLiveQuery(() => db.services.where("carId").equals(carId).toArray(), [carId]);
}

/** Every reading and service of every car, for the garage's reminders; undefined while loading. */
export function useAllMileage(): { readings: Reading[]; services: Service[] } | undefined {
  return useLiveQuery(async () => ({ readings: await db.readings.toArray(), services: await db.services.toArray() }), []);
}
