import Dexie, { type EntityTable, type Table } from "dexie";
import type { Car } from "@/domain/car";
import type { Cost, Recurring } from "@/domain/costs";
import type { Mod } from "@/domain/mod";
import type { Photo } from "@/domain/photo";
import type { Reading, Service } from "@/domain/mileage";
import type { Term } from "@/domain/terms";
import { normalizeStoredMod, termsToSeed, timesApart, type StoredMod } from "./legacy";
import { stampExisting, stampWrites, type Deleted } from "./stamps";

// Everything the app knows lives in this one on-device database (IndexedDB,
// through Dexie). Nothing is sent anywhere. Only files in this folder touch it.

export interface Setting {
  key: string;
  value: string;
}

export class GarageDB extends Dexie {
  cars!: EntityTable<Car, "id">;
  mods!: EntityTable<Mod, "id">;
  settings!: Table<Setting, string>;
  photos!: EntityTable<Photo, "id">;
  readings!: EntityTable<Reading, "id">;
  services!: EntityTable<Service, "id">;
  terms!: EntityTable<Term, "id">;
  costs!: EntityTable<Cost, "id">;
  recurring!: EntityTable<Recurring, "id">;
  deleted!: Table<Deleted, string>;

  constructor(name = "garage") {
    super(name);
    this.version(1).stores({
      cars: "++id, createdAt",
      mods: "++id, carId, status, createdAt",
    });
    // Version 2: a modification gets a dated timeline and a list of expenses
    // instead of one price; settings are kept in their own table.
    this.version(2)
      .stores({
        cars: "++id, createdAt",
        mods: "++id, carId, status, createdAt",
        settings: "key",
      })
      .upgrade((tx) =>
        tx
          .table("mods")
          .toCollection()
          .modify((stored: StoredMod, ref: { value: unknown }) => {
            // the whole record is replaced, so the old `price` goes with it
            ref.value = normalizeStoredMod(stored);
          }),
      );
    // Version 3: photos of cars and modifications, and a cover photo per car.
    this.version(3).stores({
      cars: "++id, createdAt",
      mods: "++id, carId, status, createdAt",
      settings: "key",
      photos: "++id, carId, modId, createdAt",
    });
    // Version 4: odometer readings and services, for mileage and service tracking.
    this.version(4).stores({
      cars: "++id, createdAt",
      mods: "++id, carId, status, createdAt",
      settings: "key",
      photos: "++id, carId, modId, createdAt",
      readings: "++id, carId, date, modId, serviceId",
      services: "++id, carId, date",
    });
    // Version 5: a modification gets a brand, a category, a priority and the
    // modifications it needs; names typed into forms are remembered in `terms`,
    // starting with the ones already in the cars and modifications.
    this.version(5)
      .stores({
        cars: "++id, createdAt",
        mods: "++id, carId, status, createdAt",
        settings: "key",
        photos: "++id, carId, modId, createdAt",
        readings: "++id, carId, date, modId, serviceId",
        services: "++id, carId, date",
        terms: "++id, &[kind+key]",
      })
      .upgrade(async (tx) => {
        const cars = await tx.table<Car>("cars").toArray();
        const mods = (await tx.table<StoredMod>("mods").toArray()).map(normalizeStoredMod);
        await tx.table("mods").bulkPut(mods);
        await tx.table("terms").bulkAdd(termsToSeed(cars, mods, Date.now()));
      });
    // Version 6: running costs besides modifications (fuel, insurance, IPVA…),
    // paid once or on a schedule, with the stored payments of those schedules.
    this.version(6).stores({
      cars: "++id, createdAt",
      mods: "++id, carId, status, createdAt",
      settings: "key",
      photos: "++id, carId, modId, createdAt",
      readings: "++id, carId, date, modId, serviceId",
      services: "++id, carId, date",
      terms: "++id, &[kind+key]",
      costs: "++id, carId, date, recurringId",
      recurring: "++id, carId",
    });
    // Version 7: a fuel cost can carry the odometer at the fill-up, kept as one
    // of the car's readings and found again by the cost it belongs to.
    this.version(7).stores({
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
    // Version 8: for taking the data to another device and back, every record
    // gets an id that is the same everywhere and the time it last changed
    // (`stamps.ts`), and what is deleted is remembered in `deleted`. The order of
    // modifications that were added together goes into their times.
    this.version(8)
      .stores({
        cars: "++id, createdAt, &uid",
        mods: "++id, carId, status, createdAt, &uid",
        settings: "key",
        photos: "++id, carId, modId, createdAt, &uid",
        readings: "++id, carId, date, modId, serviceId, costId, &uid",
        services: "++id, carId, date, &uid",
        terms: "++id, &[kind+key]",
        costs: "++id, carId, date, recurringId, &uid",
        recurring: "++id, carId, &uid",
        deleted: "uid",
      })
      .upgrade(async (tx) => {
        await stampExisting(tx);
        const mods = tx.table<StoredMod>("mods");
        for (const [id, createdAt] of timesApart(await mods.toArray())) await mods.update(id, { createdAt });
      });
    stampWrites(this);
    // A copy of the first version that is still open somewhere (another Safari
    // tab, say) can keep writing old-style records after the upgrade. Reading
    // fills those in too, so the screens never meet a half-shaped record.
    // (Dexie also runs this when a lookup finds nothing.)
    this.mods.hook("reading", (stored: StoredMod | undefined) => stored && normalizeStoredMod(stored));
  }
}

export const db = new GarageDB();

// A tab still showing an older version of the app can hold up an upgrade. The
// first read, before any screen is drawn, may already have run into that, so
// it is remembered for whoever asks later.
let blocked = false;
db.on("blocked", () => {
  blocked = true;
});

/**
 * Opens the database now, so that a failure shows up as an error instead of an
 * empty garage. `onBlocked` is told if an older tab is holding up an upgrade;
 * opening carries on by itself once that tab is closed.
 */
export async function openDatabase(onBlocked: () => void): Promise<void> {
  if (blocked) onBlocked();
  db.on("blocked", onBlocked);
  try {
    await db.open();
    blocked = false;
  } finally {
    db.on("blocked").unsubscribe(onBlocked);
  }
}
