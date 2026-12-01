import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseTakeout, writeTakeout } from "@/domain/takeout";
import { deleteCar, saveCar } from "./cars";
import { deleteCost, deleteRecurring, saveCost, saveRecurring, settleDue } from "./costs";
import { GarageDB } from "./db";
import { deleteReading, deleteService, saveReading, saveService } from "./mileage";
import { addMods, deleteMod, saveMod } from "./mods";
import { addPhotos, deletePhotos, setCoverPhoto } from "./photos";
import { setCurrency } from "./settings";
import { exportTakeout, importTakeout } from "./takeout";
import { forgetTerm } from "./terms";

// Three devices that start with the same garage, on which things are then done
// at random, through the same functions the screens use, now and then bringing
// in one another's takeout. No case thought up by hand finds what this finds:
// however they got there, once the takeouts have gone round, all three must
// hold the same garage, with nothing pointing at what is gone and nothing
// twice. The dice are seeded, so a run that fails fails again.

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const STEPS = 100;

// The clock is the test's. It does not move at every step, so that things also
// happen on two devices at the very same moment.
const START = Date.UTC(2026, 10, 1, 12);
let now = START;
beforeEach(() => {
  now = START;
  vi.spyOn(Date, "now").mockImplementation(() => now);
});
afterEach(() => vi.restoreAllMocks());

/** Numbers from 0 up to 1 that look random and are the same for the same seed. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  };
}

const picture = (name: string) => ({
  full: new Blob(["full " + name], { type: "image/jpeg" }),
  thumb: new Blob(["thumb " + name], { type: "image/jpeg" }),
  width: 16,
  height: 12,
});
const mod = {
  brand: "",
  category: "",
  priority: "high" as const,
  status: "planned" as const,
  dates: {},
  expenses: [],
  notes: "",
  links: [],
  dependsOn: [] as number[],
};
const insurance = { type: "insurance" as const, amount: 500, months: [1, 4, 7, 10], start: "2026-01-10", note: "" };
const NO_PHOTOS = { add: [], remove: [] };

/** Does one thing on the device; `tag` names whatever it makes or changes. */
async function doSomething(d: GarageDB, roll: () => number, tag: string): Promise<void> {
  const pick = <T>(of: readonly T[]): T => of[Math.floor(roll() * of.length)];
  const chance = (of: number) => roll() < of;
  const cars = await d.cars.toArray();
  // the payments of a recurring cost and the readings of modifications come up more often: of those there is one per thing
  const what = Math.floor(roll() * 24);
  if (cars.length === 0 || (what === 0 && chance(0.3))) {
    await saveCar(undefined, { name: tag, make: pick(["Honda", "honda", "Mazda"]), model: "", notes: "" }, d);
    return;
  }
  const car = pick(cars);
  const [mods, photos, costs, recurring, services, readings] = await Promise.all([
    d.mods.where("carId").equals(car.id).toArray(),
    d.photos.where("carId").equals(car.id).toArray(),
    d.costs.where("carId").equals(car.id).toArray(),
    d.recurring.where("carId").equals(car.id).toArray(),
    d.services.where("carId").equals(car.id).toArray(),
    d.readings.where("carId").equals(car.id).toArray(),
  ]);
  switch (what) {
    case 1:
      await saveCar(car.id, { name: tag, make: car.make, model: car.model, notes: tag }, d);
      return;
    case 2:
      if (chance(0.3)) await deleteCar(car.id, d);
      return;
    case 3:
    case 4: {
      const draft = {
        ...mod,
        name: tag,
        brand: pick(["BC", "bc", "Bilstein"]),
        dependsOn: mods.length > 0 && chance(0.6) ? [pick(mods).id] : [],
      };
      const extras = {
        photos: { add: chance(0.4) ? [picture(tag)] : [], remove: [] },
        installReading: chance(0.3) ? { date: "2026-10-20", km: 1000 } : undefined,
      };
      await saveMod(car.id, undefined, draft, extras, d);
      return;
    }
    case 5:
    case 21: {
      if (mods.length === 0) return;
      const { id, carId: _car, createdAt: _made, updatedAt: _changed, ...draft } = pick(mods);
      const installReading = pick([{ date: "2026-10-21", km: 2000 }, null, undefined]);
      await saveMod(car.id, id, { ...draft, name: tag }, { photos: NO_PHOTOS, installReading }, d);
      return;
    }
    case 6:
      if (mods.length > 0) await deleteMod(pick(mods).id, d);
      return;
    case 7:
      return addPhotos(car.id, undefined, [picture(tag)], d);
    case 8:
      if (photos.length > 0) await setCoverPhoto(car.id, pick(photos).id, d);
      return;
    case 9:
      if (photos.length > 0) await deletePhotos([pick(photos).id], d);
      return;
    case 10: {
      const fillUp = { type: "fuel" as const, amount: 10, date: "2026-10-25", note: tag, liters: 4, km: chance(0.5) ? 5000 : undefined };
      await saveCost(car.id, undefined, fillUp, d);
      return;
    }
    case 11: {
      const once = costs.filter((cost) => cost.recurringId === undefined);
      if (once.length === 0) return;
      const fillUp = { type: "fuel" as const, amount: 11, date: "2026-10-26", note: tag, km: chance(0.5) ? 6000 : undefined };
      await saveCost(car.id, pick(once).id, fillUp, d);
      return;
    }
    case 12:
      if (costs.length > 0) await deleteCost(pick(costs).id, d);
      return;
    case 13: {
      const id = recurring.length < 2 ? undefined : pick(recurring).id;
      const scope = pick(["all", "fromToday"] as const);
      await saveRecurring(car.id, id, { ...insurance, amount: 600, note: tag }, "2026-11-01", scope, d);
      return;
    }
    case 14:
    case 22:
    case 23: {
      if (recurring.length === 0) return;
      const settlement = chance(0.5) ? ("skipped" as const) : { amount: 480, date: "2026-07-09", note: tag };
      await settleDue(pick(recurring), pick(["2026-04-10", "2026-07-10"]), settlement, d);
      return;
    }
    case 15:
      if (recurring.length > 0) await deleteRecurring(pick(recurring).id, d);
      return;
    case 16: {
      const id = services.length > 0 && chance(0.5) ? pick(services).id : undefined;
      await saveService(car.id, id, { date: "2026-09-01", km: chance(0.5) ? 3000 : undefined, notes: tag }, d);
      return;
    }
    case 17:
      if (services.length > 0) await deleteService(pick(services).id, d);
      return;
    case 18: {
      const terms = await d.terms.toArray();
      if (terms.length > 0 && chance(0.5)) return forgetTerm(pick(terms).id, d);
      return setCurrency(pick(["BRL", "USD", undefined]), d);
    }
    case 19:
      if (readings.length > 0 && chance(0.5)) return deleteReading(pick(readings).id, d);
      await saveReading(car.id, undefined, { date: "2026-10-30", km: 7000 }, d);
      return;
    default: {
      const batch = [tag + " a", tag + " b", tag + " c"].map((name) => ({ draft: { ...mod, name }, needsAdded: [] }));
      await addMods(car.id, batch, d);
      return;
    }
  }
}

/** Takes the garage out of one device and brings it in on the other, the way it travels: as garage.json and its files. */
async function carry(from: GarageDB, to: GarageDB): Promise<void> {
  const { document, files } = await exportTakeout(from);
  const read = parseTakeout(writeTakeout(document));
  if (!read.ok) throw new Error("The app can't read its own takeout: " + read.error.where);
  await importTakeout(read.value, new Map(files.map((file) => [file.path, file.blob])), "merge", to);
}

/** What in storage points at something that is not there, or is there twice though the app keeps one. */
async function wrongWith(d: GarageDB): Promise<string[]> {
  const [cars, mods, photos, costs, recurring, services, readings] = await Promise.all([
    d.cars.toArray(),
    d.mods.toArray(),
    d.photos.toArray(),
    d.costs.toArray(),
    d.recurring.toArray(),
    d.services.toArray(),
    d.readings.toArray(),
  ]);
  const idsOf = (rows: readonly { id: number }[]) => new Set(rows.map((row) => row.id));
  const [isCar, isMod, isPhoto, isCost, isRecurring, isService] = [cars, mods, photos, costs, recurring, services].map((rows) => {
    const ids = idsOf(rows);
    return (id: number | undefined) => id === undefined || ids.has(id);
  });
  const twice = (things: readonly (string | undefined)[]) => {
    const said = things.filter((thing) => thing !== undefined);
    return said.length !== new Set(said).size;
  };
  const wrong = {
    "a cover that is gone": cars.some((car) => !isPhoto(car.coverPhotoId)),
    "a modification of no car": mods.some((each) => !isCar(each.carId)),
    "a need that is gone": mods.some((each) => !each.dependsOn.every(isMod)),
    "a photo of nothing": photos.some((photo) => !isCar(photo.carId) || !isMod(photo.modId)),
    "a payment of nothing": costs.some((cost) => !isCar(cost.carId) || !isRecurring(cost.recurringId)),
    "a service of no car": services.some((service) => !isCar(service.carId)),
    "a recurring cost of no car": recurring.some((each) => !isCar(each.carId)),
    "a reading of nothing": readings.some(
      (reading) => !isCar(reading.carId) || !isMod(reading.modId) || !isService(reading.serviceId) || !isCost(reading.costId),
    ),
    "a payment settled twice": twice(
      costs.map((cost) => (cost.recurringId === undefined || cost.due === undefined ? undefined : cost.recurringId + " " + cost.due)),
    ),
    "two readings of one modification": twice(readings.map((reading) => reading.modId?.toString())),
    "two readings of one service": twice(readings.map((reading) => reading.serviceId?.toString())),
    "two readings of one payment": twice(readings.map((reading) => reading.costId?.toString())),
  };
  return Object.entries(wrong)
    .filter(([, found]) => found)
    .map(([what]) => what);
}

/** The garage a device holds, as the text of its garage.json, whenever it is taken out. */
async function holds(d: GarageDB): Promise<string> {
  return writeTakeout({ ...(await exportTakeout(d)).document, exportedAt: "" });
}

/** A car with a bit of everything, for the devices to start from. */
async function startGarage(d: GarageDB): Promise<void> {
  const carId = await saveCar(undefined, { name: "Daily", make: "Honda", model: "Civic", notes: "" }, d);
  const extras = { photos: { add: [picture("start")], remove: [] }, installReading: { date: "2026-10-01", km: 500 } };
  await saveMod(carId, undefined, { ...mod, name: "Coilovers" }, extras, d);
  await saveRecurring(carId, undefined, insurance, "2026-11-01", "all", d);
  await saveService(carId, undefined, { date: "2026-08-01", km: 100, notes: "" }, d);
  await saveCost(carId, undefined, { type: "fuel", amount: 10, date: "2026-10-02", note: "", liters: 4, km: 600 }, d);
}

describe("three devices, whatever is done on them", () => {
  it.each(SEEDS)("hold the same garage once their takeouts have gone round (seed %i)", async (seed) => {
    const roll = dice(seed);
    const devices = [0, 1, 2].map((i) => new GarageDB("devices-test-" + seed + "-" + i));
    await startGarage(devices[0]);
    await carry(devices[0], devices[1]);
    await carry(devices[0], devices[2]);
    for (let step = 0; step < STEPS; step++) {
      if (roll() < 0.5) now += 60_000;
      const at = Math.floor(roll() * 3);
      if (roll() < 0.2) {
        const to = devices[(at + 1 + Math.floor(roll() * 2)) % 3];
        await carry(devices[at], to);
        expect(await wrongWith(to), "after step " + step).toEqual([]);
      } else await doSomething(devices[at], roll, "step " + step);
    }
    // Round twice: the first time, a device that had deleted a car can leave out what another
    // added to it, before the takeout arrives in which the car was changed since and so stays.
    const round = [devices[0], devices[1], devices[2], devices[0], devices[1]];
    for (let turn = 0; turn < 2; turn++) {
      for (const [i, to] of round.entries()) if (i > 0) await carry(round[i - 1], to);
    }
    const [first, ...others] = await Promise.all(devices.map(holds));
    for (const other of others) expect(other).toEqual(first);
    for (const device of devices) expect(await wrongWith(device)).toEqual([]);
  });
});
