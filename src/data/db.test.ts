import "fake-indexeddb/auto";
import Dexie from "dexie";
import { describe, expect, it } from "vitest";
import { modTotal } from "@/domain/mod";
import { namesByKind, recentFirst } from "@/domain/terms";
import { moveTo } from "@/domain/timeline";
import { deleteCar, saveCar } from "./cars";
import { saveCost } from "./costs";
import { GarageDB } from "./db";
import { NO_EXTRAS, addMods, advanceMod, deleteMod, saveMod } from "./mods";
import { deleteReading, deleteService, saveReading, saveService, setServiceInterval } from "./mileage";
import { addPhotos, deletePhotos, setCoverPhoto } from "./photos";
import { readLanguageSetting, setCurrency, setLanguage } from "./settings";
import { forgetTerm, rememberTerms } from "./terms";

let n = 0;
const fresh = () => new GarageDB("test-" + n++);
const car = { name: "Daily", make: "Honda", model: "Civic", year: 1999, notes: "" };
const mod = {
  name: "Coilovers",
  brand: "",
  category: "",
  priority: "medium" as const,
  status: "planned" as const,
  dates: { planned: "2026-11-01" },
  expenses: [{ label: "Part", amount: 900 }],
  notes: "",
  links: [{ url: "https://shop.example.com/c", label: "" }],
  dependsOn: [] as number[],
};
/** What storage adds to a record that was there before version 8: an id, and the time it was last changed. */
const stamped = (updatedAt: number) => ({ uid: expect.any(String), updatedAt });
const names = async (d: GarageDB, kind: string) =>
  (await d.terms.toArray())
    .filter((term) => term.kind === kind)
    .map((term) => term.name)
    .sort();

describe("garage database", () => {
  it("adds, edits and deletes cars and mods", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, { ...car, engine: "B16", fuel: "Gasoline", purchasePrice: 5000, purchaseDate: "2020-05-01" }, d);
    await saveCar(carId, { ...car, name: "Track car", engine: "B18" }, d);
    const savedCar = await d.cars.get(carId);
    expect(savedCar?.name).toBe("Track car");
    expect(savedCar?.engine).toBe("B18");
    expect(savedCar?.fuel).toBeUndefined(); // a spec left out of the edit is removed
    expect(typeof savedCar?.createdAt).toBe("number");

    const modId = await saveMod(carId, undefined, mod, NO_EXTRAS, d);
    await saveMod(
      carId,
      modId,
      {
        ...mod,
        status: "installed",
        dates: moveTo(mod.dates, "installed", "2026-11-20"),
        expenses: [...mod.expenses, { label: "Paint", amount: 150.5 }],
      },
      NO_EXTRAS,
      d,
    );
    const saved = (await d.mods.get(modId))!;
    expect(saved.status).toBe("installed");
    expect(saved.dates).toEqual({ planned: "2026-11-01", installed: "2026-11-20" });
    expect(modTotal(saved)).toBe(1050.5);
    expect(saved.links[0].url).toBe("https://shop.example.com/c");

    await deleteMod(modId, d);
    expect(await d.mods.count()).toBe(0);
  });

  it("deleting a car removes only that car's mods", async () => {
    const d = fresh();
    const a = await saveCar(undefined, car, d);
    const b = await saveCar(undefined, { ...car, name: "Other" }, d);
    await saveMod(a, undefined, mod, NO_EXTRAS, d);
    await saveMod(a, undefined, mod, NO_EXTRAS, d);
    await saveMod(b, undefined, mod, NO_EXTRAS, d);
    await deleteCar(a, d);
    expect(await d.cars.count()).toBe(1);
    const left = await d.mods.toArray();
    expect(left.length).toBe(1);
    expect(left[0].carId).toBe(b);
  });

  it("carries data from the first version of the app over", async () => {
    const name = "test-" + n++;
    // the database exactly as version 1 of the app made it
    const old = new Dexie(name);
    old.version(1).stores({ cars: "++id, createdAt", mods: "++id, carId, status, createdAt" });
    const created = new Date(2026, 10, 3, 12).getTime();
    const updated = new Date(2026, 10, 9, 12).getTime();
    const carId = await old.table("cars").add({ ...car, createdAt: created });
    await old.table("mods").bulkAdd([
      {
        carId,
        name: "Exhaust",
        status: "installed",
        price: 450,
        notes: "n",
        links: [{ url: "https://a.example/x", label: "shop" }],
        createdAt: created,
        updatedAt: updated,
      },
      { carId, name: "Wheels", status: "planned", notes: "", links: [], createdAt: created, updatedAt: created },
    ]);
    old.close();

    const d = new GarageDB(name);
    expect(await d.cars.count()).toBe(1);
    const mods = await d.mods.orderBy("id").toArray();
    expect(mods.length).toBe(2);
    expect(mods[0]).toMatchObject({
      name: "Exhaust",
      status: "installed",
      dates: { installed: "2026-11-09" },
      expenses: [{ label: "", amount: 450 }],
      notes: "n",
      carId,
    });
    expect(mods[0].links).toEqual([{ url: "https://a.example/x", label: "shop" }]);
    expect("price" in mods[0]).toBe(false);
    expect(mods[1]).toMatchObject({ name: "Wheels", status: "planned", dates: { planned: "2026-11-03" }, expenses: [] });
    expect(mods[1]).toMatchObject({ brand: "", category: "", priority: "medium", dependsOn: [] });
    expect(await d.settings.count()).toBe(0);
    // the names already in the data start the lists
    expect(await names(d, "make")).toEqual(["Honda"]);
    expect(await names(d, "linkLabel")).toEqual(["shop"]);
    expect(await names(d, "expenseLabel")).toEqual([]);
  });

  it("copes with old-style records written after the upgrade", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    // what a still-open copy of the first version would write
    await (d.mods as unknown as { add(x: unknown): Promise<number> }).add({
      carId,
      name: "Late",
      status: "bought",
      price: 80,
      notes: "",
      links: [],
      createdAt: 1,
      updatedAt: new Date(2026, 4, 4, 12).getTime(),
    });
    await (d.mods as unknown as { add(x: unknown): Promise<number> }).add({
      carId,
      name: "Odd",
      priority: "urgent",
      status: "??",
      price: "12.5",
      createdAt: 1,
    });
    const [late, odd] = await d.mods.where("carId").equals(carId).sortBy("id");
    expect(late).toMatchObject({ status: "bought", dates: { bought: "2026-05-04" }, expenses: [{ label: "", amount: 80 }] });
    expect(modTotal(late)).toBe(80);
    expect(odd).toMatchObject({ status: "planned", expenses: [{ label: "", amount: 12.5 }], links: [], notes: "" });
    expect(odd).toMatchObject({ brand: "", category: "", priority: "medium", dependsOn: [] });
  });

  it("remembers the chosen language; automatic removes the choice", async () => {
    const d = fresh();
    expect(await readLanguageSetting(d)).toBe("automatic");
    await setLanguage("pt-BR", d);
    expect(await readLanguageSetting(d)).toBe("pt-BR");
    await setLanguage("automatic", d);
    expect(await d.settings.get("language")).toBeUndefined();
    expect(await readLanguageSetting(d)).toBe("automatic");
    await d.settings.put({ key: "language", value: "fr-FR" }); // not a language the app has
    expect(await readLanguageSetting(d)).toBe("automatic");
  });

  it("remembers the chosen currency", async () => {
    const d = fresh();
    await setCurrency("EUR", d);
    expect((await d.settings.get("currency"))?.value).toBe("EUR");
    await setCurrency(undefined, d);
    expect(await d.settings.get("currency")).toBeUndefined();
  });

  it("saves a new car or replaces an existing one's details", async () => {
    const d = fresh();
    await saveCar(undefined, { ...car, color: "Red" }, d);
    const [added] = await d.cars.toArray();
    await saveCar(added.id, { ...car, name: "Renamed" }, d);
    const [saved] = await d.cars.toArray();
    expect(await d.cars.count()).toBe(1);
    expect(saved).toMatchObject({ id: added.id, name: "Renamed", createdAt: added.createdAt });
    expect(saved.color).toBeUndefined();
  });

  it("saves a new mod or updates an existing one", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    await saveMod(carId, undefined, mod, NO_EXTRAS, d);
    const [added] = await d.mods.toArray();
    await saveMod(carId, added.id, { ...mod, name: "BC coilovers" }, NO_EXTRAS, d);
    const [saved] = await d.mods.toArray();
    expect(await d.mods.count()).toBe(1);
    expect(saved).toMatchObject({ id: added.id, carId, name: "BC coilovers", createdAt: added.createdAt });
  });

  it("advances a mod one step, stamping the day, and stops at installed", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveMod(carId, undefined, mod, NO_EXTRAS, d);
    await advanceMod((await d.mods.get(id))!, "2026-11-05", undefined, d);
    expect(await d.mods.get(id)).toMatchObject({ status: "bought", dates: { planned: "2026-11-01", bought: "2026-11-05" } });
    await advanceMod((await d.mods.get(id))!, "2026-11-06", undefined, d);
    await advanceMod((await d.mods.get(id))!, "2026-11-07", undefined, d);
    expect(await d.mods.get(id)).toMatchObject({
      status: "installed",
      dates: { planned: "2026-11-01", bought: "2026-11-05", installed: "2026-11-06" },
    });
  });

  it("keeps what a mod was planned to cost when it is bought, until the person changes it", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const id = await saveMod(carId, undefined, mod, NO_EXTRAS, d);
    const priceless = await saveMod(carId, undefined, { ...mod, expenses: [] }, NO_EXTRAS, d);
    await advanceMod((await d.mods.get(id))!, "2026-11-05", undefined, d);
    await advanceMod((await d.mods.get(priceless))!, "2026-11-05", undefined, d);
    expect((await d.mods.get(id))?.estimate).toBe(900);
    expect(await d.mods.get(priceless)).not.toHaveProperty("estimate"); // nothing was planned to compare with
    // the real price goes in; the estimate stays, also once installed
    const bought = (await d.mods.get(id))!;
    await saveMod(carId, id, { ...bought, expenses: [{ label: "Part", amount: 1000 }] }, NO_EXTRAS, d);
    await advanceMod((await d.mods.get(id))!, "2026-11-06", undefined, d);
    expect(await d.mods.get(id)).toMatchObject({ status: "installed", estimate: 900, expenses: [{ label: "Part", amount: 1000 }] });
    // cleared in the form: gone from storage
    await saveMod(carId, id, { ...mod, status: "installed", estimate: undefined }, NO_EXTRAS, d);
    expect(await d.mods.get(id)).not.toHaveProperty("estimate");
  });

  it("reads a stored estimate only when it is an amount", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const stored = { ...mod, carId, status: "bought", createdAt: 1, updatedAt: 1 };
    // written as they might be by hand or by a damaged copy: the table is used untyped
    await d.table("mods").bulkAdd([900, "900", Number.NaN, Infinity, -5, 0, null].map((estimate) => ({ ...stored, estimate })));
    const read = await d.mods.where("carId").equals(carId).sortBy("id");
    expect(read.map((m) => m.estimate)).toEqual([900, undefined, undefined, undefined, undefined, undefined, undefined]);
    expect(read[1]).not.toHaveProperty("estimate");
  });
  it("keeps photos with their car and modification, and the cover with the car", async () => {
    const d = fresh();
    const blob = new Blob(["jpeg"], { type: "image/jpeg" });
    const draft = { full: blob, thumb: blob, width: 4, height: 3 };
    const carId = await saveCar(undefined, car, d);
    const modId = await saveMod(carId, undefined, mod, { photos: { add: [draft, draft], remove: [] } }, d);
    await addPhotos(carId, undefined, [draft], d);
    const photos = await d.photos.where("carId").equals(carId).sortBy("id");
    expect(photos.map((p) => p.modId)).toEqual([modId, modId, undefined]);
    expect(photos[0].full.type).toBe("image/jpeg");

    await setCoverPhoto(carId, photos[0].id, d);
    expect((await d.cars.get(carId))?.coverPhotoId).toBe(photos[0].id);
    // editing the car keeps the cover
    await saveCar(carId, { ...car, name: "Renamed" }, d);
    expect((await d.cars.get(carId))?.coverPhotoId).toBe(photos[0].id);
    // deleting the cover photo clears the choice
    await deletePhotos([photos[0].id], d);
    expect((await d.cars.get(carId))?.coverPhotoId).toBeUndefined();
    expect(await d.photos.count()).toBe(2);
    // saving the mod with one photo removed and one added
    await saveMod(carId, modId, mod, { photos: { add: [draft], remove: [photos[1].id] } }, d);
    expect((await d.photos.where("modId").equals(modId).toArray()).map((p) => p.id)).not.toContain(photos[1].id);
    expect(await d.photos.where("modId").equals(modId).count()).toBe(1);
    // deleting the mod deletes its photos, not the car's
    await deleteMod(modId, d);
    expect(await d.photos.count()).toBe(1);
    // deleting the car deletes the rest
    await deleteCar(carId, d);
    expect(await d.photos.count()).toBe(0);
  });

  it("a database from the second version opens with an empty photos table and nothing lost", async () => {
    const name = "test-" + n++;
    const old = new Dexie(name);
    old.version(2).stores({ cars: "++id, createdAt", mods: "++id, carId, status, createdAt", settings: "key" });
    const carId = await old.table("cars").add({ ...car, createdAt: 1 });
    await old.table("mods").add({ ...mod, carId, createdAt: 1, updatedAt: 1 });
    await old.table("settings").put({ key: "currency", value: "EUR" });
    old.close();
    const d = new GarageDB(name);
    expect(await d.cars.count()).toBe(1);
    expect(await d.mods.count()).toBe(1);
    expect((await d.settings.get("currency"))?.value).toBe("EUR");
    expect(await d.photos.count()).toBe(0);
  });

  it("logs readings and services, links readings to installs and services, and cleans up after them", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const manual = await saveReading(carId, undefined, { date: "2026-01-01", km: 10_000 }, d);
    await saveReading(carId, manual, { date: "2026-01-02", km: 10_050 }, d);
    expect(await d.readings.get(manual)).toMatchObject({ carId, date: "2026-01-02", km: 10_050 });

    // a service with an odometer counts as a reading; without one it has none
    const serviceId = await saveService(carId, undefined, { date: "2026-02-01", km: 11_000, notes: "Oil" }, d);
    expect(await d.readings.where("serviceId").equals(serviceId).first()).toMatchObject({ date: "2026-02-01", km: 11_000 });
    await saveService(carId, serviceId, { date: "2026-02-01", km: undefined, notes: "Oil" }, d);
    expect(await d.readings.where("serviceId").equals(serviceId).count()).toBe(0);
    expect((await d.services.get(serviceId))?.km).toBeUndefined();
    await saveService(carId, serviceId, { date: "2026-02-02", km: 11_100, notes: "Oil" }, d);

    // installing with an odometer, then moving it back, then deleting the mod
    const modId = await saveMod(
      carId,
      undefined,
      { ...mod, status: "installed" },
      { ...NO_EXTRAS, installReading: { date: "2026-03-01", km: 12_000 } },
      d,
    );
    expect(await d.readings.where("modId").equals(modId).first()).toMatchObject({ km: 12_000 });
    await saveMod(carId, modId, mod, { ...NO_EXTRAS, installReading: { date: "2026-03-02", km: 12_100 } }, d);
    expect(await d.readings.where("modId").equals(modId).count()).toBe(1);
    await saveMod(carId, modId, mod, { ...NO_EXTRAS, installReading: null }, d);
    expect(await d.readings.where("modId").equals(modId).count()).toBe(0);
    const other = await saveMod(carId, undefined, mod, NO_EXTRAS, d);
    await advanceMod((await d.mods.get(other))!, "2026-04-01", undefined, d); // bought: no reading
    await advanceMod((await d.mods.get(other))!, "2026-04-02", 13_000, d); // installed, with the odometer
    expect(await d.readings.where("modId").equals(other).first()).toMatchObject({ date: "2026-04-02", km: 13_000 });
    await deleteMod(other, d);
    expect(await d.readings.where("modId").equals(other).count()).toBe(0);

    await setServiceInterval(carId, { everyKm: 5_000 }, d);
    await saveCar(carId, { ...car, name: "Renamed" }, d); // the car form keeps the interval
    expect((await d.cars.get(carId))?.serviceInterval).toEqual({ everyKm: 5_000 });

    await deleteService(serviceId, d);
    expect(await d.readings.where("serviceId").equals(serviceId).count()).toBe(0);
    await deleteReading(manual, d);
    await saveReading(carId, undefined, { date: "2026-05-01", km: 14_000 }, d);
    await saveService(carId, undefined, { date: "2026-05-01", km: 14_000, notes: "" }, d);
    await deleteCar(carId, d);
    expect(await d.readings.count()).toBe(0);
    expect(await d.services.count()).toBe(0);
  });

  it("remembers the names typed into cars and modifications, each once per list", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, { ...car, make: "Honda" }, d);
    await saveCar(undefined, { ...car, make: " honda " }, d);
    expect(await names(d, "make")).toEqual(["Honda"]); // the spelling it was first saved with
    const labeled = {
      ...mod,
      brand: "BC Racing",
      category: "Suspensão",
      expenses: [
        { label: "Part", amount: 900 },
        { label: "", amount: 50 },
      ],
      links: [{ url: "https://shop.example.com/c", label: "Shop" }],
    };
    const modId = await saveMod(carId, undefined, labeled, NO_EXTRAS, d);
    await saveMod(carId, modId, { ...labeled, brand: "bc racing", category: "suspensao" }, NO_EXTRAS, d);
    await saveMod(carId, undefined, { ...labeled, brand: "Eibach", category: "" }, NO_EXTRAS, d);
    expect(await names(d, "brand")).toEqual(["BC Racing", "Eibach"]);
    expect(await names(d, "category")).toEqual(["Suspensão"]);
    expect(await names(d, "expenseLabel")).toEqual(["Part"]);
    expect(await names(d, "linkLabel")).toEqual(["Shop"]);

    // taking a name off the list leaves the modification alone
    const [eibach] = (await d.terms.toArray()).filter((term) => term.name === "Eibach");
    await forgetTerm(eibach.id, d);
    expect(await names(d, "brand")).toEqual(["BC Racing"]);
    expect((await d.mods.toArray()).map((m) => m.brand)).toContain("Eibach");
    // and deleting everything keeps the lists
    await deleteCar(carId, d);
    expect(await names(d, "brand")).toEqual(["BC Racing"]);
  });

  it("a name that is used again moves to the front of its list", async () => {
    const d = fresh();
    const brands = async () => namesByKind(recentFirst(await d.terms.toArray())).brand;
    await rememberTerms([{ kind: "brand", name: "Enkei" }], d, 100);
    await rememberTerms([{ kind: "brand", name: "Pirelli" }], d, 200);
    expect(await brands()).toEqual(["Pirelli", "Enkei"]);
    await rememberTerms([{ kind: "brand", name: "enkei" }], d, 300);
    expect(await brands()).toEqual(["Enkei", "Pirelli"]);
  });

  it("saving the same new name from several places at once stores it once", async () => {
    const d = fresh();
    await Promise.all([1, 2, 3].map(() => rememberTerms([{ kind: "brand", name: "Bilstein" }], d)));
    expect(await names(d, "brand")).toEqual(["Bilstein"]);
  });

  it("deleting a modification frees the ones that needed it", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const tires = await saveMod(carId, undefined, { ...mod, name: "Tires" }, NO_EXTRAS, d);
    const spacers = await saveMod(carId, undefined, { ...mod, name: "Spacers" }, NO_EXTRAS, d);
    const wheels = await saveMod(carId, undefined, { ...mod, name: "Wheels", dependsOn: [tires, spacers] }, NO_EXTRAS, d);
    expect((await d.mods.get(wheels))?.dependsOn).toEqual([tires, spacers]);
    await deleteMod(tires, d);
    expect((await d.mods.get(wheels))?.dependsOn).toEqual([spacers]);
    await deleteMod(wheels, d); // the one that needs others goes without touching them
    expect((await d.mods.toArray()).map((m) => m.name)).toEqual(["Spacers"]);
    await deleteMod(wheels, d); // already gone: nothing happens
    expect(await d.mods.count()).toBe(1);
    // saving a form that was left open on a deleted modification changes nothing either
    expect(await saveMod(carId, wheels, { ...mod, name: "Wheels", brand: "Enkei" }, NO_EXTRAS, d)).toBe(wheels);
    expect(await d.mods.count()).toBe(1);
    expect(await names(d, "brand")).toEqual([]);
  });

  it("adds a batch of modifications in order, linked to each other and to ones on the car, with their names remembered", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const alignment = await saveMod(carId, undefined, { ...mod, name: "Alignment" }, NO_EXTRAS, d);
    const ids = await addMods(
      carId,
      [
        { draft: { ...mod, name: "Wheels", brand: "Enkei", dependsOn: [alignment] }, needsAdded: [1, 2] },
        { draft: { ...mod, name: "Tires", brand: "Pirelli", category: "Wheels & tires" }, needsAdded: [] },
        { draft: { ...mod, name: "Spacers", dependsOn: [] }, needsAdded: [] },
      ],
      d,
    );
    expect(ids).toHaveLength(3);
    const [wheels, tires, spacers] = await Promise.all(ids.map((id) => d.mods.get(id)));
    expect(wheels).toMatchObject({ carId, name: "Wheels", dependsOn: [alignment, ids[1], ids[2]] });
    expect(tires).toMatchObject({ carId, name: "Tires", dependsOn: [] });
    expect(spacers?.dependsOn).toEqual([]);
    // the car's list is newest first: the batch shows in the order it was given
    const listed = await d.mods.where("carId").equals(carId).reverse().sortBy("createdAt");
    expect(listed.map((m) => m.name).slice(0, 3)).toEqual(["Wheels", "Tires", "Spacers"]);
    expect(await names(d, "brand")).toEqual(["Enkei", "Pirelli"]);
    expect(await names(d, "category")).toEqual(["Wheels & tires"]);
    expect(await addMods(carId, [], d)).toEqual([]);
  });

  it("adds none of a batch when one of them cannot be stored", async () => {
    const d = fresh();
    const carId = await saveCar(undefined, car, d);
    const unstorable = { ...mod, name: "Bad", notes: (() => "functions cannot be stored") as unknown as string };
    await expect(
      addMods(
        carId,
        [
          { draft: { ...mod, name: "Good", brand: "Enkei" }, needsAdded: [] },
          { draft: unstorable, needsAdded: [] },
        ],
        d,
      ),
    ).rejects.toThrow();
    expect(await d.mods.count()).toBe(0);
    expect(await names(d, "brand")).toEqual([]);
  });

  it("a database from the fourth version gains the new fields and the lists of names, and nothing is lost", async () => {
    const name = "test-" + n++;
    const old = new Dexie(name);
    old.version(4).stores({
      cars: "++id, createdAt",
      mods: "++id, carId, status, createdAt",
      settings: "key",
      photos: "++id, carId, modId, createdAt",
      readings: "++id, carId, date, modId, serviceId",
      services: "++id, carId, date",
    });
    const carId = Number(await old.table("cars").add({ ...car, make: "Mazda", createdAt: 1, serviceInterval: { everyKm: 5000 } }));
    await old.table("cars").add({ ...car, make: "mazda", createdAt: 2 });
    await old.table("cars").add({ name: "No make", createdAt: 3 }); // a damaged record must not stop the upgrade
    // exactly what version 4 stored: no brand, category, priority or needs
    const v4Mod = {
      name: "Coilovers",
      status: "bought",
      dates: { planned: "2026-11-01", bought: "2026-11-05" },
      expenses: [
        { label: "Peça", amount: 900 },
        { label: "Frete", amount: 80 },
      ],
      notes: "n",
      links: [{ url: "https://shop.example.com/c", label: "Loja" }],
      createdAt: 5,
      updatedAt: 6,
    };
    const modId = Number(await old.table("mods").add({ ...v4Mod, carId }));
    await old.table("mods").add({ ...v4Mod, carId, name: "Exhaust", expenses: [{ label: "peca", amount: 1 }], links: [], updatedAt: 9 });
    // records damaged in ways the app never writes must not stop the upgrade either
    await old.table("mods").add({ ...v4Mod, carId, name: "No labels", expenses: [{ amount: 5 }], links: [{ url: "https://x.example" }] });
    await old.table("mods").add({ ...v4Mod, carId, name: "Holes", expenses: [null], links: ["https://y.example"] });
    await old.table("readings").add({ carId, modId, date: "2026-11-05", km: 1000 });
    await old.table("services").add({ carId, date: "2026-10-01", notes: "Oil" });
    await old.table("settings").put({ key: "currency", value: "BRL" });
    old.close();

    const d = new GarageDB(name);
    expect(await d.mods.get(modId)).toEqual({
      ...v4Mod,
      id: modId,
      carId,
      brand: "",
      category: "",
      priority: "medium",
      dependsOn: [],
      ...stamped(6),
    });
    expect(await d.cars.get(carId)).toMatchObject({ make: "Mazda", serviceInterval: { everyKm: 5000 } });
    expect(await d.readings.count()).toBe(1);
    expect(await d.services.count()).toBe(1);
    expect((await d.settings.get("currency"))?.value).toBe("BRL");
    expect(await d.mods.count()).toBe(4);
    expect(await names(d, "make")).toEqual(["Mazda"]);
    expect(await names(d, "expenseLabel")).toEqual(["Frete", "peca"]); // "peca": the spelling on the modification changed last
    expect(await names(d, "linkLabel")).toEqual(["Loja"]);
    expect(await names(d, "brand")).toEqual([]);
    // the stored records themselves were filled in, not only what is read
    d.close();
    const raw = new Dexie(name);
    await raw.open();
    expect(await raw.table("mods").get(modId)).toMatchObject({ priority: "medium", dependsOn: [], brand: "", category: "" });
    raw.close();
  });

  it("a database from the fifth version opens with running-cost tables and nothing lost", async () => {
    const name = "test-" + n++;
    const old = new Dexie(name);
    old.version(5).stores({
      cars: "++id, createdAt",
      mods: "++id, carId, status, createdAt",
      settings: "key",
      photos: "++id, carId, modId, createdAt",
      readings: "++id, carId, date, modId, serviceId",
      services: "++id, carId, date",
      terms: "++id, &[kind+key]",
    });
    const carId = Number(await old.table("cars").add({ ...car, createdAt: 1 }));
    const v5Mod = { ...mod, carId, createdAt: 2, updatedAt: 3 };
    const modId = Number(await old.table("mods").add(v5Mod));
    await old.table("readings").add({ carId, date: "2026-11-05", km: 1000, createdAt: 4 });
    await old.table("services").add({ carId, date: "2026-10-01", notes: "Oil", createdAt: 5 });
    await old.table("terms").add({ kind: "make", key: "honda", name: "Honda", usedAt: 6 });
    await old.table("settings").put({ key: "currency", value: "BRL" });
    old.close();

    const d = new GarageDB(name);
    await d.open();
    expect(d.verno).toBe(8);
    expect(await d.cars.get(carId)).toEqual({ ...car, id: carId, createdAt: 1, ...stamped(1) });
    expect(await d.mods.get(modId)).toEqual({ ...v5Mod, id: modId, ...stamped(3) });
    expect(await d.readings.count()).toBe(1);
    expect(await d.services.count()).toBe(1);
    expect(await d.terms.count()).toBe(1);
    expect((await d.settings.get("currency"))?.value).toBe("BRL");
    expect(await d.costs.count()).toBe(0);
    expect(await d.recurring.count()).toBe(0);
  });

  it("a database from the sixth version opens with its readings and costs as they were, and finds a reading by its fuel cost", async () => {
    const name = "test-" + n++;
    const old = new Dexie(name);
    old.version(6).stores({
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
    const carId = Number(await old.table("cars").add({ ...car, createdAt: 1 }));
    const v6Mod = { ...mod, carId, createdAt: 2, updatedAt: 3 };
    const modId = Number(await old.table("mods").add(v6Mod));
    const service = { carId, date: "2026-10-01", km: 900, notes: "Oil", createdAt: 4 };
    const serviceId = Number(await old.table("services").add(service));
    const readings = [
      { carId, date: "2026-10-01", km: 900, serviceId, createdAt: 4 },
      { carId, date: "2026-11-05", km: 1000, modId, createdAt: 5 },
      { carId, date: "2026-11-20", km: 1500, createdAt: 6 },
    ];
    const readingIds = await old.table("readings").bulkAdd(readings, { allKeys: true });
    const fuel = { carId, type: "fuel", amount: 250, date: "2026-11-20", note: "Shell", createdAt: 7 };
    const costId = Number(await old.table("costs").add(fuel));
    const insurance = { carId, type: "insurance", amount: 500, months: [1, 7], start: "2026-01-10", note: "", createdAt: 8 };
    const recurringId = Number(await old.table("recurring").add(insurance));
    await old.table("terms").add({ kind: "make", key: "honda", name: "Honda", usedAt: 9 });
    await old.table("settings").put({ key: "currency", value: "BRL" });
    old.close();

    const d = new GarageDB(name);
    await d.open();
    expect(d.verno).toBe(8);
    expect(await d.cars.toArray()).toEqual([{ ...car, id: carId, createdAt: 1, ...stamped(1) }]);
    expect(await d.mods.toArray()).toEqual([{ ...v6Mod, id: modId, ...stamped(3) }]);
    expect(await d.services.toArray()).toEqual([{ ...service, id: serviceId, ...stamped(4) }]);
    expect(await d.readings.orderBy("id").toArray()).toEqual(
      readings.map((reading, i) => ({ ...reading, id: readingIds[i], ...stamped(reading.createdAt) })),
    );
    expect(await d.costs.toArray()).toEqual([{ ...fuel, id: costId, ...stamped(7) }]);
    expect(await d.recurring.toArray()).toEqual([{ ...insurance, id: recurringId, ...stamped(8) }]);
    expect(await d.terms.count()).toBe(1);
    expect((await d.settings.get("currency"))?.value).toBe("BRL");
    // the old links still find their readings, and the new one works
    expect((await d.readings.where("serviceId").equals(serviceId).first())?.km).toBe(900);
    expect((await d.readings.where("modId").equals(modId).first())?.km).toBe(1000);
    expect(await d.readings.where("costId").equals(costId).count()).toBe(0);
    await saveCost(carId, costId, { type: "fuel", amount: 250, date: "2026-11-20", note: "Shell", liters: 40, km: 1500 }, d);
    expect(await d.readings.where("costId").equals(costId).toArray()).toMatchObject([{ carId, date: "2026-11-20", km: 1500 }]);
  });

  it("a database from the third version opens with mileage tables and nothing lost", async () => {
    const name = "test-" + n++;
    const old = new Dexie(name);
    old.version(3).stores({
      cars: "++id, createdAt",
      mods: "++id, carId, status, createdAt",
      settings: "key",
      photos: "++id, carId, modId, createdAt",
    });
    const carId = Number(await old.table("cars").add({ ...car, createdAt: 1, coverPhotoId: 7 }));
    await old.table("photos").add({ carId, full: new Blob(["x"]), thumb: new Blob(["x"]), width: 1, height: 1, createdAt: 1 });
    old.close();
    const d = new GarageDB(name);
    expect(await d.cars.get(carId)).toMatchObject({ coverPhotoId: 7 });
    expect(await d.photos.count()).toBe(1);
    expect(await d.readings.count()).toBe(0);
    expect(await d.services.count()).toBe(0);
  });
});
