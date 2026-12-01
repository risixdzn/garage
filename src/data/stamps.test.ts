import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteCar, saveCar } from "./cars";
import { deleteCost, deleteRecurring, saveCost, saveRecurring, settleDue } from "./costs";
import { GarageDB } from "./db";
import { deleteReading, deleteService, saveReading, saveService, setServiceInterval } from "./mileage";
import { NO_EXTRAS, NO_PHOTO_CHANGES, addMods, advanceMod, deleteMod, saveMod } from "./mods";
import { addPhotos, deletePhotos, setCoverPhoto } from "./photos";
import { setCurrency, setMonthlyBudget } from "./settings";
import { STAMPED, writeAsGiven, type Deleted, type Stamp, type StoredSetting } from "./stamps";
import { forgetTerm } from "./terms";

let n = 0;
const fresh = () => new GarageDB("stamps-test-" + n++);
const car = { name: "Daily", make: "Honda", model: "Civic", year: 1999, notes: "" };
const mod = {
  name: "Coilovers",
  brand: "",
  category: "",
  priority: "medium" as const,
  status: "planned" as const,
  dates: { planned: "2026-11-01" },
  expenses: [],
  notes: "",
  links: [],
  dependsOn: [] as number[],
};
const fuel = { type: "fuel" as const, amount: 250, date: "2026-11-20", note: "" };
const insurance = { type: "insurance" as const, amount: 500, months: [1, 7], start: "2026-01-10", note: "" };
const photo = { full: new Blob(["full"]), thumb: new Blob(["thumb"]), width: 4, height: 3 };

type Stamped = Stamp & { id: number };
const stampOf = async (d: GarageDB, table: (typeof STAMPED)[number], id: number): Promise<Stamp> => {
  const { uid, updatedAt } = await d
    .table<Stamped, number>(table)
    .get(id)
    .then((row) => row || { uid: "", updatedAt: NaN });
  return { uid, updatedAt };
};
const uidsOf = async (d: GarageDB, table: (typeof STAMPED)[number]) =>
  (await d.table<Stamped, number>(table).toArray()).map((row) => row.uid);
const deletedUids = async (d: GarageDB) => (await d.deleted.toArray()).map((deleted) => deleted.uid).sort();

// The clock is the tests': each step says what time it is.
let now = 0;
beforeEach(() => {
  now = 1_000;
  vi.spyOn(Date, "now").mockImplementation(() => now);
});
afterEach(() => vi.restoreAllMocks());

describe("what storage stamps on a record", () => {
  it("gives every new record an id of its own and the time it was made", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const modId = await saveMod(
      carId,
      undefined,
      mod,
      { photos: { add: [photo], remove: [] }, installReading: { date: "2026-11-02", km: 10 } },
      d,
    );
    await addMods(carId, [{ draft: mod, needsAdded: [] }], d);
    const costId = await saveCost(carId, undefined, { ...fuel, km: 20 }, d);
    const recurringId = await saveRecurring(carId, undefined, insurance, "2026-08-01", "all", d);
    const readingId = await saveReading(carId, undefined, { date: "2026-11-03", km: 30 }, d);
    const serviceId = await saveService(carId, undefined, { date: "2026-11-04", km: 40, notes: "" }, d);
    const stamps = [
      await stampOf(d, "cars", carId),
      await stampOf(d, "mods", modId),
      await stampOf(d, "costs", costId),
      await stampOf(d, "recurring", recurringId),
      await stampOf(d, "readings", readingId),
      await stampOf(d, "services", serviceId),
    ];
    for (const stamp of stamps) expect(stamp).toEqual({ uid: expect.stringMatching(/^[0-9a-f]{32}$/), updatedAt: 1_000 });
    const all = (await Promise.all(STAMPED.map((table) => uidsOf(d, table)))).flat();
    expect(all.length).toBe(1 + 2 + 1 + 1 + 4 + 1 + 1); // the install, the fuel and the service each logged a reading too
    expect(new Set(all).size).toBe(all.length);
    expect(all.every((uid) => uid.length === 32)).toBe(true);
  });

  it("keeps the id and moves the time on when a record is changed, however it is saved", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const costId = await saveCost(carId, undefined, fuel, d);
    const recurringId = await saveRecurring(carId, undefined, insurance, "2026-08-01", "all", d);
    const readingId = await saveReading(carId, undefined, { date: "2026-11-03", km: 30 }, d);
    const serviceId = await saveService(carId, undefined, { date: "2026-11-04", notes: "" }, d);
    await addPhotos(carId, undefined, [photo], d);
    const [photoId] = await d.photos.toCollection().primaryKeys();
    const before = {
      car: await stampOf(d, "cars", carId),
      cost: await stampOf(d, "costs", costId),
      recurring: await stampOf(d, "recurring", recurringId),
      reading: await stampOf(d, "readings", readingId),
      service: await stampOf(d, "services", serviceId),
    };

    now = 2_000;
    await saveCar(carId, { ...car, name: "Renamed" }, d); // replaces the whole record
    await saveCost(carId, costId, { ...fuel, amount: 1 }, d);
    await saveRecurring(carId, recurringId, { ...insurance, amount: 1 }, "2026-08-01", "all", d);
    await saveReading(carId, readingId, { date: "2026-11-03", km: 31 }, d); // changes some fields
    await saveService(carId, serviceId, { date: "2026-11-04", notes: "Oil" }, d);
    expect(await stampOf(d, "cars", carId)).toEqual({ uid: before.car.uid, updatedAt: 2_000 });
    expect(await stampOf(d, "costs", costId)).toEqual({ uid: before.cost.uid, updatedAt: 2_000 });
    expect(await stampOf(d, "recurring", recurringId)).toEqual({ uid: before.recurring.uid, updatedAt: 2_000 });
    expect(await stampOf(d, "readings", readingId)).toEqual({ uid: before.reading.uid, updatedAt: 2_000 });
    expect(await stampOf(d, "services", serviceId)).toEqual({ uid: before.service.uid, updatedAt: 2_000 });

    now = 3_000;
    await setServiceInterval(carId, { everyKm: 5_000 }, d);
    expect(await stampOf(d, "cars", carId)).toEqual({ uid: before.car.uid, updatedAt: 3_000 });
    now = 4_000;
    await setCoverPhoto(carId, photoId, d);
    expect(await stampOf(d, "cars", carId)).toEqual({ uid: before.car.uid, updatedAt: 4_000 });
    now = 5_000;
    const paymentId = await settleDue({ ...insurance, id: recurringId, carId, createdAt: 0 }, "2026-01-10", "skipped", d);
    const payment = await stampOf(d, "costs", paymentId);
    now = 6_000;
    await settleDue({ ...insurance, id: recurringId, carId, createdAt: 0 }, "2026-01-10", { amount: 480, date: "2026-01-09", note: "" }, d);
    expect(await stampOf(d, "costs", paymentId)).toEqual({ uid: payment.uid, updatedAt: 6_000 });
  });

  it("leaves a modification the time its own save gives it", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const modId = await saveMod(carId, undefined, mod, NO_EXTRAS, d);
    const { uid } = await stampOf(d, "mods", modId);
    now = 2_000;
    await saveMod(carId, modId, { ...mod, notes: "soon" }, NO_EXTRAS, d);
    expect(await d.mods.get(modId)).toMatchObject({ uid, createdAt: 1_000, updatedAt: 2_000 });
    now = 3_000;
    await advanceMod({ ...mod, id: modId, carId, createdAt: 1_000, updatedAt: 2_000 }, "2026-11-05", undefined, d);
    expect(await stampOf(d, "mods", modId)).toEqual({ uid, updatedAt: 3_000 });
    // a change that says nothing about the time (another modification stops being needed) still counts as one
    const [otherId] = await addMods(carId, [{ draft: { ...mod, dependsOn: [modId] }, needsAdded: [] }], d);
    now = 4_000;
    await deleteMod(modId, d);
    expect(await d.mods.get(otherId)).toMatchObject({ dependsOn: [], updatedAt: 4_000 });
  });

  it("stamps a setting with the time it was chosen", async () => {
    const d = fresh();
    const settings = d.table<StoredSetting, string>("settings");
    await setCurrency("EUR", d);
    expect(await settings.get("currency")).toEqual({ key: "currency", value: "EUR", updatedAt: 1_000 });
    now = 2_000;
    await setCurrency("BRL", d);
    expect(await settings.get("currency")).toEqual({ key: "currency", value: "BRL", updatedAt: 2_000 });
  });
});

describe("what storage remembers of a deletion", () => {
  /** A car with one of everything; the ids storage uses and the ones that hold everywhere. */
  async function garage(d: GarageDB) {
    const carId = await saveCar(undefined, car, d);
    const modId = await saveMod(
      carId,
      undefined,
      mod,
      { photos: { add: [photo], remove: [] }, installReading: { date: "2026-11-02", km: 10 } },
      d,
    );
    const [needingId] = await addMods(carId, [{ draft: { ...mod, dependsOn: [modId] }, needsAdded: [] }], d);
    await addPhotos(carId, undefined, [photo], d);
    const costId = await saveCost(carId, undefined, { ...fuel, km: 20 }, d);
    const recurringId = await saveRecurring(carId, undefined, insurance, "2026-08-01", "all", d);
    const paymentId = await settleDue({ ...insurance, id: recurringId, carId, createdAt: 0 }, "2026-01-10", "skipped", d);
    const readingId = await saveReading(carId, undefined, { date: "2026-11-03", km: 30 }, d);
    const serviceId = await saveService(carId, undefined, { date: "2026-11-04", km: 40, notes: "" }, d);
    const uid = async (table: (typeof STAMPED)[number], id: number | undefined) =>
      id === undefined ? "" : (await stampOf(d, table, id)).uid;
    const linked = async (field: "modId" | "costId" | "serviceId", id: number) =>
      uid("readings", (await d.readings.where(field).equals(id).first())?.id);
    const [modPhoto, carPhoto] = await d.photos.orderBy("id").primaryKeys();
    return {
      ids: { carId, modId, needingId, costId, recurringId, paymentId, readingId, serviceId, modPhoto, carPhoto },
      uids: {
        car: await uid("cars", carId),
        mod: await uid("mods", modId),
        needing: await uid("mods", needingId),
        modReading: await linked("modId", modId),
        modPhoto: await uid("photos", modPhoto),
        carPhoto: await uid("photos", carPhoto),
        cost: await uid("costs", costId),
        costReading: await linked("costId", costId),
        recurring: await uid("recurring", recurringId),
        payment: await uid("costs", paymentId),
        reading: await uid("readings", readingId),
        service: await uid("services", serviceId),
        serviceReading: await linked("serviceId", serviceId),
      },
    };
  }

  it("notes each thing that is deleted, and when, with whatever went with it", async () => {
    const d = fresh();
    const { ids, uids } = await garage(d);
    expect(await d.deleted.count()).toBe(0);

    now = 2_000;
    await deleteReading(ids.readingId, d);
    expect(await d.deleted.toArray()).toEqual([{ uid: uids.reading, deletedAt: 2_000 }]);
    await deleteService(ids.serviceId, d);
    await deleteCost(ids.costId, d);
    expect(await deletedUids(d)).toEqual([uids.reading, uids.service, uids.serviceReading, uids.cost, uids.costReading].sort());
    await deleteRecurring(ids.recurringId, d);
    await deletePhotos([ids.carPhoto], d);
    expect(await deletedUids(d)).toEqual(
      [uids.reading, uids.service, uids.serviceReading, uids.cost, uids.costReading, uids.recurring, uids.payment, uids.carPhoto].sort(),
    );
    await deleteMod(ids.modId, d);
    // the modification that needed it is changed, not deleted
    expect(await deletedUids(d)).toEqual(
      Object.values(uids)
        .filter((uid) => uid !== uids.car && uid !== uids.needing)
        .sort(),
    );
    expect((await d.deleted.toArray()).every((deleted) => deleted.deletedAt === 2_000)).toBe(true);
  });

  it("notes everything a deleted car takes with it", async () => {
    const d = fresh();
    const { ids, uids } = await garage(d);
    const other = await saveCar(undefined, { ...car, name: "Other" }, d);
    await saveMod(other, undefined, mod, NO_EXTRAS, d);
    await deleteCar(ids.carId, d);
    expect(await deletedUids(d)).toEqual(Object.values(uids).sort());
  });

  it("notes a reading or a photo that a save takes away", async () => {
    const d = fresh();
    const { ids, uids } = await garage(d);
    await saveCost(ids.carId, ids.costId, fuel, d); // no odometer any more
    await saveService(ids.carId, ids.serviceId, { date: "2026-11-04", notes: "" }, d);
    await saveMod(ids.carId, ids.modId, mod, { photos: { ...NO_PHOTO_CHANGES, remove: [ids.modPhoto] }, installReading: null }, d);
    expect(await deletedUids(d)).toEqual([uids.costReading, uids.serviceReading, uids.modReading, uids.modPhoto].sort());
  });

  it("notes a name taken off its list and a setting put back to automatic, by what they are", async () => {
    const d = fresh();
    await saveCar(undefined, car, d);
    await setCurrency("EUR", d);
    await setMonthlyBudget(500, d);
    now = 2_000;
    await forgetTerm((await d.terms.toArray())[0].id, d);
    await setCurrency(undefined, d);
    await setMonthlyBudget(undefined, d);
    await setMonthlyBudget(undefined, d); // nothing there to take away
    expect(await d.deleted.orderBy("uid").toArray()).toEqual([
      { uid: "setting:currency", deletedAt: 2_000 },
      { uid: "setting:monthlyBudget", deletedAt: 2_000 },
      { uid: "term:make:honda", deletedAt: 2_000 },
    ]);
  });

  it("refuses a deletion that has nowhere to be noted, and deletes nothing", async () => {
    const d = fresh();
    const { ids } = await garage(d);
    await expect(d.readings.delete(ids.readingId)).rejects.toThrow(/deleted/);
    await expect(d.transaction("rw", d.costs, d.readings, () => d.costs.where("carId").equals(ids.carId).delete())).rejects.toThrow(
      /deleted/,
    );
    await expect(d.settings.delete("nothing")).resolves.toBeUndefined();
    expect(await d.readings.get(ids.readingId)).toBeDefined();
    expect(await d.costs.count()).toBe(2);
    expect(await d.deleted.count()).toBe(0);
  });

  it("stores and deletes as told in a transaction that writes as given", async () => {
    const d = fresh();
    const { ids, uids } = await garage(d);
    now = 2_000;
    await d.transaction("rw", d.tables, async (tx) => {
      writeAsGiven(tx);
      await d.cars.update(ids.carId, { notes: "as given" });
      await d.readings.delete(ids.readingId);
      await d.settings.put({ key: "currency", value: "EUR" });
    });
    expect(await d.cars.get(ids.carId)).toMatchObject({ notes: "as given", uid: uids.car, updatedAt: 1_000 });
    expect(await d.deleted.count()).toBe(0);
    expect(await d.settings.get("currency")).toEqual({ key: "currency", value: "EUR" });
  });
});

/** The database as the version before the stamps made it. */
function version7(name: string): Dexie {
  const old = new Dexie(name);
  old.version(7).stores({
    cars: "++id, createdAt",
    mods: "++id, carId, status, createdAt",
    settings: "key",
    photos: "++id, carId, modId, createdAt",
    readings: "++id, carId, date, modId, serviceId, costId",
    services: "++id, carId, date",
    terms: "++id, &[kind+key]",
    costs: "++id, carId, date, recurringId",
    recurring: "++id, carId",
  });
  return old;
}

describe("a database from before the stamps (version 7)", () => {
  it("gives modifications that were added together times a tick apart, so that their order is in them", async () => {
    const name = "stamps-test-" + n++;
    const old = version7(name);
    await old.table("cars").bulkAdd([
      { ...car, createdAt: 10 },
      { ...car, createdAt: 11 },
    ]);
    const added = (name: string, carId: number, createdAt: number) => ({ ...mod, name, carId, createdAt, updatedAt: createdAt });
    // the list is newest first, and of those of the same moment the one stored last comes first
    const listed = (d: Dexie) =>
      d.table<{ name: string; createdAt: number }>("mods").where("carId").equals(1).reverse().sortBy("createdAt");
    await old
      .table("mods")
      .bulkAdd([
        added("before", 1, 20),
        added("third", 1, 30),
        added("second", 1, 30),
        added("other car's", 2, 30),
        added("first", 1, 30),
        added("right after", 1, 31),
        added("later", 1, 40),
      ]);
    const order = ["later", "right after", "first", "second", "third", "before"];
    expect((await listed(old)).map((each) => each.name)).toEqual(order);
    old.close();

    const d = new GarageDB(name);
    expect((await listed(d)).map((each) => [each.name, each.createdAt])).toEqual([
      ["later", 40],
      ["right after", 33],
      ["first", 32],
      ["second", 31],
      ["third", 30],
      ["before", 20],
    ]);
    // nobody changed them: they are as old as they were
    expect((await d.mods.toArray()).map((each) => each.updatedAt)).toEqual([20, 30, 30, 30, 30, 31, 40]);
    expect((await d.mods.get(4))?.createdAt).toBe(30);
  });

  it("keeps everything, and every record gets an id and the time it last changed", async () => {
    const name = "stamps-test-" + n++;
    const old = version7(name);
    const rows = {
      cars: [
        { ...car, createdAt: 10 },
        { ...car, name: "Other", createdAt: 11 },
      ],
      mods: [
        { ...mod, carId: 1, createdAt: 20, updatedAt: 25 },
        { ...mod, carId: 1, dependsOn: [1], createdAt: 21, updatedAt: 21 },
      ],
      photos: [{ ...photo, carId: 1, modId: 1, createdAt: 30 }],
      readings: [
        { carId: 1, date: "2026-11-05", km: 1000, modId: 1, createdAt: 40 },
        { carId: 1, date: "2026-11-20", km: 1500, costId: 1, createdAt: 41 },
      ],
      services: [{ carId: 1, date: "2026-10-01", notes: "Oil", createdAt: 50 }],
      costs: [{ ...fuel, carId: 1, km: 1500, createdAt: 60 }],
      recurring: [{ ...insurance, carId: 1, createdAt: 70 }],
    };
    for (const table of STAMPED) await old.table(table).bulkAdd(rows[table]);
    await old.table("terms").add({ kind: "make", key: "honda", name: "Honda", usedAt: 80 });
    await old.table("settings").put({ key: "currency", value: "BRL" });
    old.close();

    now = 9_000;
    const d = new GarageDB(name);
    await d.open();
    expect(d.verno).toBe(8);
    const uids: string[] = [];
    for (const table of STAMPED) {
      const after = await d.table<Stamped & { createdAt: number }, number>(table).orderBy(":id").toArray();
      // a modification keeps the time it had; the others never changed that anyone knows of
      const changed = (row: { createdAt: number; updatedAt?: number }) => (row.updatedAt === undefined ? row.createdAt : row.updatedAt);
      expect(after).toEqual(
        rows[table].map((row, i) => ({ ...row, id: i + 1, uid: expect.stringMatching(/^[0-9a-f]{32}$/), updatedAt: changed(row) })),
      );
      uids.push(...after.map((row) => row.uid));
    }
    expect(new Set(uids).size).toBe(10);
    expect(await d.terms.toArray()).toEqual([{ id: 1, kind: "make", key: "honda", name: "Honda", usedAt: 80 }]);
    // when a setting was chosen is not known: any choice made from now on, on any device, is newer
    expect(await d.settings.toArray()).toEqual([{ key: "currency", value: "BRL", updatedAt: 1 }]);
    expect(await d.deleted.count()).toBe(0);
    expect(await (await d.photos.get(1))?.full.text()).toBe("full");
    // and the app goes on from there
    now = 10_000;
    await saveCar(1, { ...car, name: "Renamed" }, d);
    expect(await stampOf(d, "cars", 1)).toEqual({ uid: uids[0], updatedAt: 10_000 });
    await deleteCar(2, d);
    expect(await d.deleted.toArray()).toEqual<Deleted[]>([{ uid: uids[1], deletedAt: 10_000 }]);
  });
});
