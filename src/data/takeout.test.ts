import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TAKEOUT_KINDS, parseTakeout, writeTakeout, type ImportMode, type TakeoutDocument } from "@/domain/takeout";
import { namesByKind, recentFirst } from "@/domain/terms";
import { deleteCar, saveCar } from "./cars";
import { deleteCost, saveCost, saveRecurring, settleDue } from "./costs";
import { GarageDB } from "./db";
import { saveReading, saveService, setServiceInterval } from "./mileage";
import { NO_EXTRAS, addMods, deleteMod, saveMod } from "./mods";
import { addPhotos, deletePhotos, setCoverPhoto } from "./photos";
import { readLanguageSetting, setCurrency, setDistanceUnit, setLanguage, setMonthlyBudget, setVolumeUnit } from "./settings";
import { exportTakeout, importTakeout, markTakeoutDone, previewImport, type TakeoutFile } from "./takeout";
import { forgetTerm, rememberTerms } from "./terms";

let n = 0;
const fresh = () => new GarageDB("takeout-test-" + n++);

// The clock is the tests': each step says what time it is.
const DAY = 86_400_000;
const START = Date.UTC(2026, 10, 1, 12);
let now = START;
beforeEach(() => {
  now = START;
  vi.spyOn(Date, "now").mockImplementation(() => now);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const civic = {
  name: "Daily",
  make: "Honda",
  model: "Civic",
  year: 1999,
  notes: "",
  engine: "B16",
  purchaseDate: "2020-05-01",
  purchasePrice: 5000,
};
const mod = {
  name: "Coilovers",
  brand: "BC Racing",
  category: "Suspensão",
  priority: "high" as const,
  status: "installed" as const,
  dates: { planned: "2026-10-01", installed: "2026-10-20" },
  expenses: [
    { label: "Part", amount: 900 },
    { label: "Installation", amount: 150.5 },
  ],
  estimate: 1000,
  notes: "Soft setting",
  links: [{ url: "https://shop.example.com/c", label: "Shop" }],
  dependsOn: [] as number[],
};
const picture = (name: string) => ({
  full: new Blob(["full " + name], { type: "image/jpeg" }),
  thumb: new Blob(["thumb " + name], { type: "image/jpeg" }),
  width: 1600,
  height: 1200,
});
const insurance = { type: "insurance" as const, amount: 500, months: [1, 4, 7, 10], start: "2026-01-10", note: "Porto" };

/** A garage with something of everything, and everything pointing at something; each thing made a minute after the one before. */
async function rich(d: GarageDB) {
  const later = () => {
    now += 60_000;
  };
  const carId = await saveCar(undefined, civic, d);
  later();
  const coilovers = await saveMod(
    carId,
    undefined,
    mod,
    { photos: { add: [picture("coilovers")], remove: [] }, installReading: { date: "2026-10-20", km: 51_000 } },
    d,
  );
  later();
  const wheels = await saveMod(
    carId,
    undefined,
    { ...mod, name: 'Wheels 17"', status: "planned", dates: { planned: "2026-11-01" }, estimate: undefined, dependsOn: [coilovers] },
    NO_EXTRAS,
    d,
  );
  later();
  await addPhotos(carId, undefined, [picture("front"), picture("back")], d);
  const [, , back] = await d.photos.orderBy("id").primaryKeys();
  await setCoverPhoto(carId, back, d);
  await setServiceInterval(carId, { everyKm: 5_000 }, d);
  later();
  const fillUp = await saveCost(
    carId,
    undefined,
    { type: "fuel", amount: 250, date: "2026-10-25", note: "Shell", liters: 40, km: 51_400 },
    d,
  );
  later();
  const wash = await saveCost(carId, undefined, { type: "wash", amount: 30, date: "2026-10-26", note: "" }, d);
  later();
  const recurringId = await saveRecurring(carId, undefined, insurance, "2026-11-01", "all", d);
  later();
  await settleDue(
    { ...insurance, id: recurringId, carId, createdAt: now },
    "2026-07-10",
    { amount: 480, date: "2026-07-09", note: "Discount" },
    d,
  );
  later();
  await settleDue({ ...insurance, id: recurringId, carId, createdAt: now }, "2026-10-10", "skipped", d);
  later();
  const serviceId = await saveService(carId, undefined, { date: "2026-09-01", km: 50_000, notes: "Oil" }, d);
  later();
  await saveReading(carId, undefined, { date: "2026-10-30", km: 51_800 }, d);
  later();
  const other = await saveCar(undefined, { name: "", make: "Mazda", model: "MX-5", notes: "Weekends" }, d);
  await saveMod(other, undefined, { ...mod, name: "Exhaust", brand: "", links: [], estimate: undefined }, NO_EXTRAS, d);
  await setLanguage("pt-BR", d);
  await setCurrency("BRL", d);
  await setDistanceUnit("mi", d);
  await setMonthlyBudget(750, d);
  return { carId, coilovers, wheels, back, fillUp, wash, recurringId, serviceId, other };
}

const filesOf = (files: readonly TakeoutFile[]) => new Map(files.map((file) => [file.path, file.blob]));

/** What a device holds, as it would take it out: the document (whenever it is made) and what is in each file. */
async function holds(d: GarageDB) {
  const { document, files } = await exportTakeout(d);
  const texts = await Promise.all(files.map(async ({ path, blob }) => [path, await blob.text()] as const));
  return { document: { ...document, exportedAt: "" }, files: Object.fromEntries(texts) };
}

/** The takeout the way it travels: as the text of garage.json and its files. */
async function takeOut(d: GarageDB): Promise<{ document: TakeoutDocument; files: Map<string, Blob> }> {
  const { document, files } = await exportTakeout(d);
  const read = parseTakeout(writeTakeout(document));
  if (!read.ok) throw new Error("The app can't read its own takeout: " + read.error.where);
  return { document: read.value, files: filesOf(files) };
}

async function carry(from: GarageDB, to: GarageDB, mode: ImportMode = "merge") {
  const { document, files } = await takeOut(from);
  return importTakeout(document, files, mode, to);
}

const NO_PHOTOS = { add: [], remove: [] };
const NOTHING = { added: 0, updated: 0, removed: 0 };
const NO_CHANGES = {
  cars: NOTHING,
  mods: NOTHING,
  costs: NOTHING,
  recurring: NOTHING,
  readings: NOTHING,
  services: NOTHING,
  photos: NOTHING,
};
/** The remembered names of each list, the most recently used first (those used at the same moment in no particular order). */
const names = async (d: GarageDB) => {
  const lists = namesByKind(recentFirst(await d.terms.toArray()));
  return { ...lists, expenseLabel: [...lists.expenseLabel].sort() };
};
const named = async (d: GarageDB, name: string) => (await d.mods.toArray()).find((each) => each.name === name);

describe("taking the garage out", () => {
  it("writes every car with everything of it inside, and the photos as files with readable names", async () => {
    const d = fresh();
    await rich(d);
    const { document, files } = await exportTakeout(d);
    expect(document.cars.map((car) => [car.name, car.make, car.modifications.length, car.costs.length, car.photos.length])).toEqual([
      ["Daily", "Honda", 2, 4, 3],
      ["", "Mazda", 1, 0, 0],
    ]);
    const [daily] = document.cars;
    const [coilovers, wheels] = daily.modifications;
    expect(wheels.needs).toEqual([coilovers.id]);
    expect(daily.coverPhoto).toBe(daily.photos[2].id);
    expect(daily.photos.map((photo) => [photo.file, photo.thumbnail, photo.modification])).toEqual([
      ["photos/daily/coilovers.jpg", "thumbnails/daily/coilovers.jpg", coilovers.id],
      ["photos/daily/2026-11-01.jpg", "thumbnails/daily/2026-11-01.jpg", undefined],
      ["photos/daily/2026-11-01-2.jpg", "thumbnails/daily/2026-11-01-2.jpg", undefined],
    ]);
    expect(files.map((file) => file.path).sort()).toEqual(daily.photos.flatMap((photo) => [photo.file, photo.thumbnail]).sort());
    expect(await filesOf(files).get("thumbnails/daily/2026-11-01-2.jpg")?.text()).toBe("thumb back");
    expect(daily.readings.map((reading) => [reading.km, reading.modification, reading.service, reading.cost])).toEqual([
      [51_000, coilovers.id, undefined, undefined],
      [51_400, undefined, undefined, daily.costs[0].id],
      [50_000, undefined, daily.services[0].id, undefined],
      [51_800, undefined, undefined, undefined],
    ]);
    expect(daily.costs.map((cost) => [cost.type, cost.recurringCost, cost.due])).toEqual([
      ["fuel", undefined, undefined],
      ["wash", undefined, undefined],
      ["insurance", daily.recurringCosts[0].id, "2026-07-10"],
      ["insurance", daily.recurringCosts[0].id, "2026-10-10"],
    ]);
    expect(document.savedLists.brand).toEqual([{ name: "BC Racing", usedAt: "2026-11-01T12:02:00.000Z" }]);
    expect(document.savedLists.make.map((saved) => saved.name)).toEqual(["Mazda", "Honda"]); // used last, listed first
    expect(document.settings.map((setting) => [setting.name, setting.value])).toEqual([
      ["currency", "BRL"],
      ["monthlyBudget", "750"],
    ]);
    // no number of this device's is in the file: ids hold everywhere
    const text = writeTakeout(document);
    expect(text).not.toMatch(/"(carId|modId|dependsOn|coverPhotoId|recurringId|uid)"/);
    expect(daily.createdAt).toBe("2026-11-01T12:00:00.000Z");
  });

  it("leaves out what a takeout can't hold, and fails rather than write one that can't be read back", async () => {
    const d = fresh();
    const ids = await rich(d);
    // storage that some older version left in a state the app itself never makes: a cover that is another car's photo
    await setCoverPhoto(ids.other, ids.back, d);
    const { document } = await takeOut(d);
    expect(document.cars.map((car) => car.coverPhoto === undefined)).toEqual([false, true]);
    // and a payment without a day
    await d.table<object>("costs").add({ carId: ids.carId, type: "fuel", amount: 10, note: "", createdAt: now });
    await expect(exportTakeout(d)).rejects.toThrow("cars[0].costs[4].date");
  });

  it("writes each saved name once, also when storage holds two spellings of it", async () => {
    const d = fresh();
    await rememberTerms([{ kind: "brand", name: "Koni" }], d);
    // a row as only an old version could have left it: the same name under another key
    await d.terms.add({ kind: "brand", name: "KONI", key: "koni (old)", usedAt: now + 1 });
    const { document } = await takeOut(d);
    expect(document.savedLists.brand.map((saved) => saved.name)).toEqual(["KONI"]); // used last
  });

  it("leaves out what is about this device: how it shows things, and when it last made a takeout", async () => {
    const a = fresh();
    await rich(a); // Portuguese and miles
    await markTakeoutDone(a);
    const b = fresh();
    now = START + DAY;
    await markTakeoutDone(b);
    await setLanguage("en-US", b);
    await setVolumeUnit("gal", b);
    expect((await exportTakeout(a)).document.settings.map((setting) => setting.name)).toEqual(["currency", "monthlyBudget"]);
    // nor does a file that says them anyway (written by hand) set them
    const { document, files } = await takeOut(a);
    const saying = {
      ...document,
      settings: [...document.settings, { name: "economyStyle", value: "l100km", updatedAt: document.exportedAt }],
    };
    for (const mode of ["merge", "replace"] as const) {
      await importTakeout(saying, files, mode, b);
      expect((await b.settings.toArray()).map(({ key, value }) => [key, value])).toEqual([
        ["currency", "BRL"],
        ["language", "en-US"],
        ["lastTakeout", String(START + DAY)],
        ["monthlyBudget", "750"],
        ["volumeUnit", "gal"],
      ]);
    }
    expect((await holds(b)).document.deleted).toEqual([]);
  });

  it("always says which currency the amounts are in: the one this device shows, when none was chosen", async () => {
    vi.stubGlobal("navigator", { languages: ["pt-BR"] });
    const phone = fresh();
    await saveCar(undefined, civic, phone);
    const taken = await takeOut(phone);
    expect(taken.document.settings).toEqual([{ name: "currency", value: "BRL", updatedAt: "1970-01-01T00:00:00.000Z" }]);
    expect(await phone.settings.count()).toBe(0); // on the phone it stays automatic

    // a laptop that would show dollars by itself shows the garage in reais from then on…
    vi.stubGlobal("navigator", { languages: ["en-US"] });
    const laptop = fresh();
    const preview = await previewImport(taken.document, new Set(), "merge", laptop);
    expect(preview.also).toEqual({ settings: 1, savedNames: 1 });
    await importTakeout(taken.document, taken.files, "merge", laptop);
    expect((await laptop.settings.get("currency"))?.value).toBe("BRL");
    expect((await holds(laptop)).document.settings).toEqual(taken.document.settings);
    // …but a laptop that has a garage of its own keeps showing it the way it did: nobody chose the phone's currency
    const used = fresh();
    await saveCar(undefined, { ...civic, name: "Typed here" }, used);
    expect((await previewImport(taken.document, new Set(), "merge", used)).also.settings).toBe(0);
    await importTakeout(taken.document, taken.files, "merge", used);
    expect(await used.settings.get("currency")).toBeUndefined();
    // (replacing it with the phone's garage takes the phone's currency too)
    await importTakeout(taken.document, taken.files, "replace", used);
    expect((await used.settings.get("currency"))?.value).toBe("BRL");
    vi.stubGlobal("navigator", { languages: ["en-US"] });
    // …and so does one on which a currency was chosen
    const chosen = fresh();
    await setCurrency("EUR", chosen);
    await importTakeout(taken.document, taken.files, "merge", chosen);
    expect((await chosen.settings.get("currency"))?.value).toBe("EUR");

    // going back to automatic is choosing what the device then shows: it wins over an earlier choice elsewhere
    now = START + DAY;
    await setCurrency("USD", phone);
    now = START + 2 * DAY;
    await setCurrency(undefined, phone);
    vi.stubGlobal("navigator", { languages: ["pt-BR"] });
    const again = await takeOut(phone);
    expect(again.document.settings).toEqual([{ name: "currency", value: "BRL", updatedAt: new Date(now).toISOString() }]);
    expect(again.document.deleted).toEqual([]);
    await importTakeout(again.document, again.files, "merge", chosen);
    expect((await chosen.settings.get("currency"))?.value).toBe("BRL");
    // and a phone that shows reais anyway is told of no change when the laptop's takeout comes back
    const back = await takeOut(laptop);
    expect((await previewImport(back.document, new Set(), "merge", phone)).also).toEqual({ settings: 0, savedNames: 0 });
  });
});

describe("bringing a takeout in on another device", () => {
  it("gives an empty device the same garage, photos and all, with everything still pointing at the right thing", async () => {
    const b = fresh();
    await saveCar(undefined, civic, b).then((id) => deleteCar(id, b)); // so that the two devices number things differently
    await b.deleted.clear();
    const a = fresh();
    await rich(a);
    now += DAY;
    const { document, files } = await takeOut(a);
    const expected = {
      cars: { added: 2, updated: 0, removed: 0 },
      mods: { added: 3, updated: 0, removed: 0 },
      costs: { added: 4, updated: 0, removed: 0 },
      recurring: { added: 1, updated: 0, removed: 0 },
      readings: { added: 4, updated: 0, removed: 0 },
      services: { added: 1, updated: 0, removed: 0 },
      photos: { added: 3, updated: 0, removed: 0 },
    };
    expect(await previewImport(document, new Set(files.keys()), "merge", b)).toEqual({
      exportedAt: document.exportedAt,
      changes: expected,
      missingPhotos: 0,
      also: { settings: 2, savedNames: 6 }, // the currency and the budget; every name the garage uses but the make this device knew
    });
    expect(await b.cars.count()).toBe(0); // looking changes nothing
    expect((await importTakeout(document, files, "merge", b)).changes).toEqual(expected);

    expect(await holds(b)).toEqual(await holds(a));
    expect(writeTakeout({ ...(await exportTakeout(b)).document, exportedAt: "" })).toBe(
      writeTakeout({ ...(await exportTakeout(a)).document, exportedAt: "" }),
    );

    // in this device's own numbers
    const [daily] = await b.cars.orderBy("createdAt").toArray();
    const coilovers = await named(b, "Coilovers");
    const wheels = await named(b, 'Wheels 17"');
    expect(daily.id).not.toBe(1);
    expect(wheels).toMatchObject({ carId: daily.id, dependsOn: [coilovers?.id] });
    const cover = await b.photos.get(daily.coverPhotoId || 0);
    expect(await cover?.full.text()).toBe("full back");
    expect(cover?.full.type).toBe("image/jpeg");
    expect(
      await b.photos
        .where("modId")
        .equals(coilovers?.id || 0)
        .count(),
    ).toBe(1);
    expect(
      await b.readings
        .where("modId")
        .equals(coilovers?.id || 0)
        .first(),
    ).toMatchObject({ carId: daily.id, km: 51_000 });
    const [recurring] = await b.recurring.toArray();
    expect((await b.costs.where("recurringId").equals(recurring.id).toArray()).map((cost) => cost.due).sort()).toEqual([
      "2026-07-10",
      "2026-10-10",
    ]);
    const [fillUp] = await b.costs.where("date").equals("2026-10-25").toArray();
    expect(await b.readings.where("costId").equals(fillUp.id).first()).toMatchObject({ km: 51_400 });
    const [service] = await b.services.toArray();
    expect(await b.readings.where("serviceId").equals(service.id).first()).toMatchObject({ km: 50_000 });
    // the names and the settings came too
    expect(await names(b)).toEqual(await names(a));
    expect((await b.settings.get("currency"))?.value).toBe("BRL");
    expect((await b.settings.get("monthlyBudget"))?.value).toBe("750");
    expect(await readLanguageSetting(b)).toBe("automatic"); // how a device shows things is its own
    // the records are as old as they were, not as old as the import
    expect(daily.createdAt).toBe(START);
    const times = async (d: GarageDB) =>
      (await d.mods.orderBy("createdAt").toArray()).map(({ createdAt, updatedAt }) => ({ createdAt, updatedAt }));
    expect(await times(b)).toEqual(await times(a));
    expect((await times(b))[0]).toEqual({ createdAt: START + 60_000, updatedAt: START + 60_000 });
  });

  it("changes nothing when the same takeout is brought in again", async () => {
    const a = fresh();
    await rich(a);
    const b = fresh();
    await carry(a, b);
    const before = { cars: await b.cars.toArray(), mods: await b.mods.toArray(), terms: await b.terms.toArray(), held: await holds(b) };
    now += DAY;
    const { document, files } = await takeOut(a);
    expect(await previewImport(document, new Set(files.keys()), "merge", b)).toMatchObject({
      changes: NO_CHANGES,
      also: { settings: 0, savedNames: 0 },
    });
    expect((await importTakeout(document, files, "merge", b)).changes).toEqual(NO_CHANGES);
    expect({ cars: await b.cars.toArray(), mods: await b.mods.toArray(), terms: await b.terms.toArray(), held: await holds(b) }).toEqual(
      before,
    );
    // and a device's own takeout changes nothing on it either
    expect((await carry(a, a)).changes).toEqual(NO_CHANGES);
  });

  it("leaves out a photo whose picture did not come, without calling it deleted", async () => {
    const a = fresh();
    await rich(a);
    const b = fresh();
    const { document, files } = await takeOut(a);
    const untyped = new Map([...files].map(([path, blob]) => [path, new Blob([blob])])); // as a zip hands them over
    untyped.delete("thumbnails/daily/2026-11-01-2.jpg"); // the cover's small copy
    const preview = await previewImport(document, new Set(untyped.keys()), "merge", b);
    expect(preview.missingPhotos).toBe(1);
    expect(preview.changes.photos).toEqual({ added: 2, updated: 0, removed: 0 });
    expect(await importTakeout(document, untyped, "merge", b)).toEqual(preview);
    const [daily] = await b.cars.orderBy("createdAt").toArray();
    expect(daily.coverPhotoId).toBeUndefined();
    expect(await b.photos.count()).toBe(2);
    expect((await b.photos.toArray()).every((photo) => photo.full.type === "image/jpeg" && photo.thumb.type === "image/jpeg")).toBe(true);
    expect(await b.deleted.count()).toBe(0);
    // the whole takeout later brings the photo, and the car its cover
    const later = await importTakeout(document, files, "merge", b);
    expect(later.changes).toEqual({
      ...NO_CHANGES,
      cars: { added: 0, updated: 1, removed: 0 },
      photos: { added: 1, updated: 0, removed: 0 },
    });
    expect(await holds(b)).toEqual(await holds(a));
    // a takeout without any of its files takes no photo away from a device that has them
    for (const mode of ["merge", "replace"] as const) {
      expect(await importTakeout(document, new Map(), mode, b)).toMatchObject({ changes: NO_CHANGES, missingPhotos: 0 });
    }
    expect(await b.photos.count()).toBe(3);
  });

  it("does not take a cover away from the device that has it, after the photo failed to come to another", async () => {
    const a = fresh();
    await rich(a);
    const b = fresh();
    await importTakeout((await takeOut(a)).document, new Map(), "merge", b); // no photo came
    await carry(b, a);
    await carry(a, b);
    const [daily] = await a.cars.orderBy("createdAt").toArray();
    expect(await (await a.photos.get(daily.coverPhotoId || 0))?.full.text()).toBe("full back");
    expect(await holds(b)).toEqual(await holds(a));
  });

  it("shows modifications that were added together in the same order", async () => {
    const a = fresh();
    const carId = await saveCar(undefined, civic, a);
    const given = ["Wheels", "Tires", "Spacers", "Alignment", "Bushings", "Brake pads", "Brake lines", "Fluid"];
    await addMods(
      carId,
      given.map((name) => ({ draft: { ...mod, name }, needsAdded: [] })),
      a,
    );
    const b = fresh();
    await carry(a, b);
    const listed = async (d: GarageDB) => {
      const [car] = await d.cars.toArray();
      return (await d.mods.where("carId").equals(car.id).reverse().sortBy("createdAt")).map((each) => each.name); // as useCarMods lists them
    };
    expect(await listed(a)).toEqual(given);
    expect(await listed(b)).toEqual(given);
  });

  it("tidies a saved name that was written by hand, as the app does what is typed", async () => {
    const b = fresh();
    const { document } = await takeOut(fresh());
    const used = { name: "  BC   Racing ", usedAt: document.exportedAt };
    await importTakeout({ ...document, savedLists: { ...document.savedLists, brand: [used] } }, new Map(), "merge", b);
    expect((await b.terms.toArray()).map(({ name, key }) => [name, key])).toEqual([["BC Racing", "bc racing"]]);
  });
});

describe("two devices passing takeouts back and forth", () => {
  it("end up the same: what either added or changed is on both, what either deleted is gone from both", async () => {
    const a = fresh();
    const ids = await rich(a);
    const b = fresh();
    await carry(a, b);

    // on A: a modification edited, a fill-up added, a photo deleted, the car's notes changed
    now = START + DAY;
    await saveMod(ids.carId, ids.coilovers, { ...mod, notes: "Stiffer at the rear" }, NO_EXTRAS, a);
    await saveCost(ids.carId, undefined, { type: "fuel", amount: 270, date: "2026-11-02", note: "", liters: 42, km: 52_000 }, a);
    const [, front] = await a.photos.orderBy("id").primaryKeys();
    await deletePhotos([front], a);
    await saveCar(ids.carId, { ...civic, notes: "A's notes" }, a);

    // on B, later: another modification edited, the same car's notes changed, a cost deleted
    now = START + 2 * DAY;
    const [daily] = await b.cars.orderBy("createdAt").toArray();
    const wheels = (await named(b, 'Wheels 17"'))!;
    await saveMod(
      daily.id,
      wheels.id,
      { ...mod, name: 'Wheels 18"', status: "planned", dates: { planned: "2026-11-01" }, dependsOn: wheels.dependsOn },
      NO_EXTRAS,
      b,
    );
    await saveCar(daily.id, { ...civic, notes: "B's notes" }, b);
    const [wash] = await b.costs.where("date").equals("2026-10-26").toArray();
    await deleteCost(wash.id, b);

    now = START + 3 * DAY;
    expect((await carry(a, b)).changes).toEqual({
      ...NO_CHANGES,
      mods: { added: 0, updated: 1, removed: 0 },
      costs: { added: 1, updated: 0, removed: 0 },
      readings: { added: 1, updated: 0, removed: 0 },
      photos: { added: 0, updated: 0, removed: 1 },
    });
    expect((await carry(b, a)).changes).toEqual({
      ...NO_CHANGES,
      cars: { added: 0, updated: 1, removed: 0 },
      mods: { added: 0, updated: 1, removed: 0 },
      costs: { added: 0, updated: 0, removed: 1 },
    });

    const held = await holds(a);
    expect(await holds(b)).toEqual(held);
    const [car] = held.document.cars;
    expect(car.notes).toBe("B's notes"); // changed last
    expect(car.modifications.map((each) => [each.name, each.notes])).toEqual([
      ["Coilovers", "Stiffer at the rear"],
      ['Wheels 18"', "Soft setting"],
    ]);
    expect(car.costs.map((cost) => cost.date).sort()).toEqual(["2026-07-09", "2026-10-10", "2026-10-25", "2026-11-02"]);
    expect(car.photos.map((photo) => photo.file)).toEqual(["photos/daily/coilovers.jpg", "photos/daily/2026-11-01.jpg"]);
    expect(Object.keys(held.files).length).toBe(4);
    expect(held.document.deleted.length).toBe(2);
    // nothing twice, on either
    for (const d of [a, b]) {
      expect(await Promise.all(TAKEOUT_KINDS.map((kind) => d.table(kind).count()))).toEqual([2, 3, 4, 1, 5, 1, 2]);
      expect(await d.terms.count()).toBe(await a.terms.count());
    }
    // and once they are the same, going round again changes nothing
    expect((await carry(a, b)).changes).toEqual(NO_CHANGES);
    expect((await carry(b, a)).changes).toEqual(NO_CHANGES);
    expect(await holds(a)).toEqual(held);
  });

  it("keeps a record that was changed on one device after it was deleted on the other", async () => {
    const a = fresh();
    const ids = await rich(a);
    const b = fresh();
    await carry(a, b);
    now = START + DAY;
    await deleteMod(ids.wheels, a);
    now = START + 2 * DAY;
    const wheels = (await named(b, 'Wheels 17"'))!;
    await saveMod(wheels.carId, wheels.id, { ...mod, name: "Wheels after all", dependsOn: wheels.dependsOn }, NO_EXTRAS, b);
    await carry(a, b);
    await carry(b, a);
    expect(await named(a, "Wheels after all")).toMatchObject({ dependsOn: [ids.coilovers] });
    expect(await holds(b)).toEqual(await holds(a));
    expect((await holds(a)).document.deleted).toEqual([]);
  });

  it("lets what was deleted take with it what the other device still had pointing at it", async () => {
    const a = fresh();
    const ids = await rich(a);
    const b = fresh();
    await carry(a, b);
    // A deletes the modification the wheels need (its photo and reading go with it), the cover photo, and the other car
    now = START + DAY;
    await deleteMod(ids.coilovers, a);
    await deletePhotos([ids.back], a);
    await deleteCar(ids.other, a);
    // B, later and not knowing: changes the wheels and the car (so B's copies win), adds a photo to the modification and a cost to the other car
    now = START + 2 * DAY;
    const [daily, other] = await b.cars.orderBy("createdAt").toArray();
    const wheels = (await named(b, 'Wheels 17"'))!;
    const coilovers = (await named(b, "Coilovers"))!;
    await saveMod(daily.id, wheels.id, { ...mod, name: "Wheels", dependsOn: wheels.dependsOn }, NO_EXTRAS, b);
    await saveCar(daily.id, { ...civic, notes: "Still has its cover here" }, b);
    await addPhotos(daily.id, coilovers.id, [picture("new")], b);
    await saveCost(other.id, undefined, { type: "wash", amount: 20, date: "2026-11-03", note: "" }, b);

    now = START + 3 * DAY;
    const brought = await carry(a, b);
    expect(brought.changes).toEqual({
      ...NO_CHANGES,
      cars: { added: 0, updated: 1, removed: 1 }, // the cover is cleared; the other car goes
      mods: { added: 0, updated: 1, removed: 2 }, // the wheels stop needing; the coilovers and the other car's exhaust go
      costs: { added: 0, updated: 0, removed: 1 },
      readings: { added: 0, updated: 0, removed: 1 },
      photos: { added: 0, updated: 0, removed: 3 },
    });
    expect(await b.cars.get(daily.id)).toMatchObject({ notes: "Still has its cover here", coverPhotoId: undefined });
    expect(await b.mods.get(wheels.id)).toMatchObject({ name: "Wheels", dependsOn: [] });
    expect(await b.cars.count()).toBe(1);
    expect(await b.costs.where("carId").equals(other.id).count()).toBe(0);
    expect((await b.photos.toArray()).map((photo) => photo.modId)).toEqual([undefined]);

    await carry(b, a);
    expect(await holds(b)).toEqual(await holds(a));
    expect(await a.cars.get(ids.carId)).toMatchObject({ notes: "Still has its cover here" });
    // A never sees what B added to things A had deleted
    expect(await a.photos.count()).toBe(1);
    expect(await a.costs.count()).toBe(4);
  });

  it("keeps one payment when both settled the same one, and one reading when both logged it with the same thing", async () => {
    const a = fresh();
    const ids = await rich(a);
    const b = fresh();
    await carry(a, b);
    const [daily] = await b.cars.orderBy("createdAt").toArray();
    const [recurring] = await b.recurring.toArray();
    const wheels = (await named(b, 'Wheels 17"'))!;
    const draft = { ...mod, name: "Wheels", dependsOn: wheels.dependsOn };
    // each settles January's payment and installs the wheels, not knowing of the other; B does both last
    now = START + DAY;
    await settleDue({ ...insurance, id: ids.recurringId, carId: ids.carId, createdAt: now }, "2026-01-10", "skipped", a);
    await saveMod(ids.carId, ids.wheels, draft, { photos: NO_PHOTOS, installReading: { date: "2026-11-02", km: 52_000 } }, a);
    now = START + 2 * DAY;
    await settleDue(recurring, "2026-01-10", { amount: 450, date: "2026-01-12", note: "" }, b);
    await saveMod(daily.id, wheels.id, draft, { photos: NO_PHOTOS, installReading: { date: "2026-11-03", km: 52_100 } }, b);

    now = START + 3 * DAY;
    await carry(a, b);
    await carry(b, a);
    for (const d of [a, b]) {
      const payments = (await d.costs.toArray()).filter((cost) => cost.due === "2026-01-10");
      expect(payments.map((cost) => cost.amount)).toEqual([450]);
      const wheelsHere = (await named(d, "Wheels"))!;
      expect((await d.readings.where("modId").equals(wheelsHere.id).toArray()).map((reading) => reading.km)).toEqual([52_100]);
    }
    expect(await holds(b)).toEqual(await holds(a));
    // and the copies left out stay out, also from a device that still has them
    expect((await carry(a, b)).changes).toEqual(NO_CHANGES);
    expect((await holds(a)).document.deleted.length).toBe(2);
  });

  it("makes one name of a name both devices saved, and one setting of a setting both chose", async () => {
    const a = fresh();
    const b = fresh();
    await rememberTerms([{ kind: "brand", name: "Bilstein" }], a);
    await setCurrency("EUR", a);
    await setMonthlyBudget(500, a);
    await setMonthlyBudget(600, b);
    now = START + DAY;
    await rememberTerms(
      [
        { kind: "brand", name: "BILSTEIN" },
        { kind: "brand", name: "Koni" },
      ],
      b,
    );
    await setCurrency("BRL", b);
    now = START + 2 * DAY;
    await setMonthlyBudget(undefined, b); // B takes its budget away, after A set one
    await forgetTerm((await b.terms.toArray()).filter((term) => term.name === "Koni")[0].id, b);

    await carry(a, b);
    await carry(b, a);
    for (const d of [a, b]) {
      // used last on B, so B's spelling and time
      expect((await d.terms.toArray()).map(({ kind, key, name, usedAt }) => ({ kind, key, name, usedAt }))).toEqual([
        { kind: "brand", key: "bilstein", name: "BILSTEIN", usedAt: START + DAY },
      ]);
      expect((await d.settings.toArray()).map(({ key, value }) => [key, value])).toEqual([["currency", "BRL"]]);
    }
    expect(await holds(b)).toEqual(await holds(a));
    expect((await a.terms.toArray())[0].id).toBe(1); // the row A had, not a second one
  });
});

describe("replacing what is on a device with a takeout", () => {
  it("leaves exactly what the takeout says, and what it says was deleted", async () => {
    const a = fresh();
    const ids = await rich(a);
    now = START + DAY;
    await deleteCost(ids.wash, a);
    const b = fresh();
    now = START + 2 * DAY;
    const mine = await saveCar(undefined, { ...civic, name: "Only on B" }, b);
    await saveMod(mine, undefined, mod, { photos: { add: [picture("b")], remove: [] } }, b);
    await saveCar(undefined, civic, b).then((id) => deleteCar(id, b));
    await setCurrency("EUR", b);
    await rememberTerms([{ kind: "make", name: "Lada" }], b);

    const { document, files } = await takeOut(a);
    const preview = await previewImport(document, new Set(files.keys()), "replace", b);
    expect(preview.changes).toEqual({
      cars: { added: 2, updated: 0, removed: 1 },
      mods: { added: 3, updated: 0, removed: 1 },
      costs: { added: 3, updated: 0, removed: 0 },
      recurring: { added: 1, updated: 0, removed: 0 },
      readings: { added: 4, updated: 0, removed: 0 },
      services: { added: 1, updated: 0, removed: 0 },
      photos: { added: 3, updated: 0, removed: 1 },
    });
    expect(await importTakeout(document, files, "replace", b)).toEqual(preview);
    expect(await holds(b)).toEqual(await holds(a));
    expect((await b.cars.toArray()).map((car) => car.name).sort()).toEqual(["", "Daily"]);
    expect((await names(b)).make).toEqual(["Mazda", "Honda"]);
    expect((await b.settings.get("currency"))?.value).toBe("BRL");
    expect(await b.deleted.count()).toBe(1); // the wash, and nothing of B's own
    expect((await carry(a, b, "replace")).changes).toEqual(NO_CHANGES);
  });

  it("goes back to an older takeout, undoing what happened since", async () => {
    const a = fresh();
    const ids = await rich(a);
    const backup = await takeOut(a);
    const before = await holds(a);
    now = START + DAY;
    await deleteMod(ids.coilovers, a);
    await saveCar(ids.carId, { ...civic, notes: "Changed since" }, a);
    await saveCar(undefined, { ...civic, name: "Bought since" }, a);
    now = START + 2 * DAY;
    const result = await importTakeout(backup.document, backup.files, "replace", a);
    expect(result.changes).toMatchObject({
      cars: { added: 0, updated: 1, removed: 1 },
      mods: { added: 1, updated: 1, removed: 0 },
      photos: { added: 1, updated: 0, removed: 0 },
      readings: { added: 1, updated: 0, removed: 0 },
    });
    // all as it was, except that what had been deleted counts as changed at the restore
    const restoredAt = new Date(now).toISOString();
    const [daily, other] = before.document.cars;
    const [coilovers, wheels] = daily.modifications;
    const [ofCoilovers, ...photos] = daily.photos;
    const [atInstall, ...readings] = daily.readings;
    const restored = {
      ...daily,
      modifications: [{ ...coilovers, updatedAt: restoredAt }, wheels],
      photos: [{ ...ofCoilovers, updatedAt: restoredAt }, ...photos],
      readings: [{ ...atInstall, updatedAt: restoredAt }, ...readings],
    };
    expect(await holds(a)).toEqual({ ...before, document: { ...before.document, cars: [restored, other] } });
    expect((await a.cars.get(ids.carId))?.id).toBe(ids.carId); // what was here keeps its number
  });

  it("brings back for good what was deleted, also where the deletion had reached another device", async () => {
    const a = fresh();
    const ids = await rich(a);
    const backup = await takeOut(a);
    const b = fresh();
    await carry(a, b);
    now = START + DAY;
    await deleteMod(ids.coilovers, a);
    await setMonthlyBudget(undefined, a);
    await carry(a, b);
    expect(await named(b, "Coilovers")).toBeUndefined();
    // meanwhile B changes something else, which the older backup must not undo there
    now = START + 2 * DAY;
    const [daily] = await b.cars.orderBy("createdAt").toArray();
    await saveCar(daily.id, { ...civic, notes: "B's notes" }, b);

    now = START + 3 * DAY;
    await importTakeout(backup.document, backup.files, "replace", a);
    await carry(b, a);
    await carry(a, b);
    for (const d of [a, b]) {
      const coilovers = (await named(d, "Coilovers"))!;
      expect(await d.photos.where("modId").equals(coilovers.id).count()).toBe(1);
      expect(await d.readings.where("modId").equals(coilovers.id).count()).toBe(1);
      expect((await d.settings.get("monthlyBudget"))?.value).toBe("750");
      expect((await d.cars.orderBy("createdAt").first())?.notes).toBe("B's notes");
    }
    expect(await holds(b)).toEqual(await holds(a));
  });

  it("brings in all of a takeout or none of it", async () => {
    const a = fresh();
    await rich(a);
    const { document, files } = await takeOut(a);
    // files that fail half-way: the cars and modifications are stored by the time the first small copy turns out not to be there
    class Lossy extends Map<string, Blob> {
      get(path: string) {
        return path.startsWith("thumbnails/") ? undefined : super.get(path);
      }
    }
    for (const mode of ["merge", "replace"] as const) {
      const b = fresh();
      const mine = await saveCar(undefined, { ...civic, name: "Only on B" }, b);
      await saveMod(mine, undefined, mod, NO_EXTRAS, b);
      await setCurrency("EUR", b);
      const before = await holds(b);
      await expect(importTakeout(document, new Lossy(files), mode, b)).rejects.toThrow(/missing/);
      expect(await holds(b)).toEqual(before);
      expect(await b.cars.count()).toBe(1);
    }
  });
});
