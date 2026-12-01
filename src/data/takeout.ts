import type { Table } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import type { Car } from "@/domain/car";
import { currencyForLocale } from "@/domain/currencies";
import type { Cost, Recurring } from "@/domain/costs";
import { phoneLocale } from "@/domain/locale";
import type { Reading, Service } from "@/domain/mileage";
import type { Mod } from "@/domain/mod";
import type { Photo } from "@/domain/photo";
import {
  TAKEOUT_KINDS,
  isGarageSetting,
  isUnchosenCurrency,
  perList,
  parseTakeout,
  placePhotos,
  toLists,
  withCurrency,
  writeTakeout,
  type ImportMode,
  type ImportPreview,
  type InCar,
  type TakeoutDocument,
  type TakeoutKind,
  type TakeoutPhoto,
} from "@/domain/takeout";
import {
  RECORD,
  SETTING,
  changesBetween,
  countChanges,
  listChanges,
  mergeTakeouts,
  otherChanges,
  restoreTakeout,
  savedName,
  takeoutOf,
  tidied,
  withoutPhotos,
} from "@/domain/takeout-merge";
import { TERM_KINDS, nameKey } from "@/domain/terms";
import { db, type GarageDB } from "./db";
import { writeAsGiven, type Stored, type StoredSetting } from "./stamps";
import {
  carRecord,
  carRow,
  costRecord,
  costRow,
  deletedRecord,
  deletedRow,
  iso,
  modRecord,
  modRow,
  nameRecord,
  needsOf,
  photoRecord,
  photoRow,
  readingRecord,
  readingRow,
  recurringRecord,
  recurringRow,
  serviceRecord,
  serviceRow,
  settingRecord,
  settingRow,
  stored,
  termRow,
  type Ids,
  type Row,
} from "./takeout-rows";

// Taking the whole garage out as one document plus its photos, and bringing
// such a takeout back in. What a takeout is and how two are joined is in
// src/domain (takeout.ts, takeout-merge.ts); here it meets storage.

/** When this device last made a takeout. About this device only, so it stays out of takeouts. */
const LAST_TAKEOUT = "lastTakeout";

/** The currency this device shows amounts in when none is chosen. */
const shownCurrency = () => currencyForLocale(phoneLocale());

/** A photo's picture or its small copy, at the path the document gives it. */
export interface TakeoutFile {
  path: string;
  blob: Blob;
}

type Pictures = Pick<Photo, "full" | "thumb">;

/** What is on this device: as a document, and what the document leaves out — the ids storage uses and the pictures. */
interface Garage {
  document: TakeoutDocument;
  ids: Ids;
  pictures: Map<string, Pictures>;
}

type StoredTable<T> = Table<Stored<T>, number, Row<T> & { id?: number }>;

/** The tables with their records as they are stored, stamps included. */
function storedTables(d: GarageDB) {
  const of = <T>(kind: TakeoutKind): StoredTable<T> => d.table(kind);
  return {
    cars: of<Car>("cars"),
    mods: of<Mod>("mods"),
    costs: of<Cost>("costs"),
    recurring: of<Recurring>("recurring"),
    readings: of<Reading>("readings"),
    services: of<Service>("services"),
    photos: of<Photo>("photos"),
    settings: d.table<StoredSetting, string>("settings"),
  };
}

async function readGarage(d: GarageDB): Promise<Garage> {
  const tables = storedTables(d);
  const [cars, mods, costs, recurring, readings, services, photos, settings, terms, deleted] = await Promise.all([
    tables.cars.toArray(),
    tables.mods.toArray(),
    tables.costs.toArray(),
    tables.recurring.toArray(),
    tables.readings.toArray(),
    tables.services.toArray(),
    tables.photos.toArray(),
    tables.settings.toArray(),
    d.terms.toArray(),
    d.deleted.toArray(),
  ]);
  const rows = { cars, mods, costs, recurring, readings, services, photos };
  const numbered = <K, V>(pair: (row: { id: number; uid: string }) => [K, V]) => ({
    cars: new Map(cars.map(pair)),
    mods: new Map(mods.map(pair)),
    costs: new Map(costs.map(pair)),
    recurring: new Map(recurring.map(pair)),
    readings: new Map(readings.map(pair)),
    services: new Map(services.map(pair)),
    photos: new Map(photos.map(pair)),
  });
  const uids = numbered(({ id, uid }) => [id, uid]);
  // a record whose car is gone (it can't be reached in the app either) stays behind
  const inCars = <T extends { carId: number }, R>(of: readonly T[], record: (row: T) => R): InCar<R>[] =>
    of.flatMap((row) => {
      const car = uids.cars.get(row.carId);
      return car === undefined ? [] : [{ ...record(row), car }];
    });
  const carRecords = rows.cars.map((car) => carRecord(car, uids));
  const modRecords = inCars(rows.mods, (mod) => modRecord(mod, uids));
  const document = takeoutOf({
    exportedAt: iso(Date.now()),
    lists: {
      cars: carRecords,
      mods: modRecords,
      costs: inCars(rows.costs, (cost) => costRecord(cost, uids)),
      recurring: inCars(rows.recurring, recurringRecord),
      readings: inCars(rows.readings, (reading) => readingRecord(reading, uids)),
      services: inCars(rows.services, serviceRecord),
      photos: placePhotos(
        carRecords,
        modRecords,
        inCars(rows.photos, (photo) => photoRecord(photo, uids)),
      ),
    },
    savedLists: perList((kind) => terms.filter((term) => term.kind === kind).map(nameRecord)),
    settings: settings.filter((setting) => isGarageSetting(setting.key)).map(settingRecord),
    deleted: deleted.map(deletedRecord),
  });
  return {
    document,
    ids: numbered(({ id, uid }) => [uid, id]),
    pictures: new Map(photos.map(({ uid, full, thumb }) => [uid, { full, thumb }])),
  };
}

/**
 * Everything on this device as a takeout: the document and the photos it
 * names. Storage may hold what a takeout can't (a record an old version left
 * pointing at nothing), so the document is made to fit together first, and
 * then read back the way bringing it in would read it: a backup that turns
 * out unreadable on the day it is needed is worse than a failure now.
 */
export async function exportTakeout(d = db): Promise<{ document: TakeoutDocument; files: TakeoutFile[] }> {
  const garage = await d.transaction("r", d.tables, () => readGarage(d));
  const { pictures } = garage;
  const document = tidied(withCurrency(garage.document, shownCurrency()));
  const read = parseTakeout(writeTakeout(document));
  if (!read.ok) throw new Error(["The takeout could not be read back:", read.error.kind, read.error.where].filter(Boolean).join(" "));
  const files = toLists(document.cars).photos.flatMap((photo) => {
    const found = pictures.get(photo.id);
    return found
      ? [
          { path: photo.file, blob: found.full },
          { path: photo.thumbnail, blob: found.thumb },
        ]
      : [];
  });
  return { document, files };
}

/** What bringing a takeout in comes to: what is here, what will be here, and the difference in numbers. */
interface ImportPlan {
  local: Garage;
  target: TakeoutDocument;
  preview: ImportPreview;
}

/**
 * Works out what this device holds after the takeout is brought in: the two
 * joined, or just what the takeout says. A photo whose picture or small copy
 * is not among the files is left out, unless it is on this device already.
 */
async function planImport(document: TakeoutDocument, came: (path: string) => boolean, mode: ImportMode, d: GarageDB): Promise<ImportPlan> {
  const local = await readGarage(d);
  const missing = new Set(
    toLists(document.cars)
      .photos.filter((photo) => !local.ids.photos.has(photo.id) && !(came(photo.file) && came(photo.thumbnail)))
      .map(RECORD.id),
  );
  // joined with a garage that is already here, a currency nobody chose must not change how that garage's amounts are shown
  const keepsItsCurrency = mode === "merge" && local.document.cars.length > 0;
  const settings = document.settings.filter(
    (setting) => isGarageSetting(setting.name) && !(keepsItsCurrency && isUnchosenCurrency(setting)),
  );
  const incoming = withoutPhotos({ ...document, settings }, missing);
  const target = mode === "merge" ? mergeTakeouts(local.document, incoming) : restoreTakeout(local.document, incoming, iso(Date.now()));
  const changes = listChanges(toLists(local.document.cars), toLists(target.cars));
  // a currency that comes to be the one this device shows anyway is no change to the person
  const also = otherChanges(withCurrency(local.document, shownCurrency()), withCurrency(target, shownCurrency()));
  return { local, target, preview: { exportedAt: document.exportedAt, changes: countChanges(changes), missingPhotos: missing.size, also } };
}

/** What bringing the takeout in would change; `filePaths` are the files that came with it. Changes nothing. */
export function previewImport(document: TakeoutDocument, filePaths: ReadonlySet<string>, mode: ImportMode, d = db): Promise<ImportPreview> {
  return d.transaction("r", d.tables, async () => (await planImport(document, (path) => filePaths.has(path), mode, d)).preview);
}

/** A zip doesn't say what its files are; the app's photos are all JPEG. */
function asJpeg(blob: Blob): Blob {
  return blob.type === "image/jpeg" ? blob : new Blob([blob], { type: "image/jpeg" });
}

/** Stores the added and the updated records, a record already here under the number it has, and notes the numbers of the new ones. */
async function store<R extends { id: string }, T>(
  table: StoredTable<T>,
  records: readonly R[],
  ids: Map<string, number>,
  toRow: (record: R) => Row<T>,
): Promise<void> {
  for (const record of records) {
    const id = ids.get(record.id);
    if (id === undefined) ids.set(record.id, await table.add(toRow(record)));
    else await table.put({ ...toRow(record), id });
  }
}

/** Makes storage hold the garage `target` instead of the one it holds, touching only what differs. For a transaction that writes as given. */
async function turnInto(
  d: GarageDB,
  { document, ids, pictures }: Garage,
  target: TakeoutDocument,
  files: ReadonlyMap<string, Blob>,
): Promise<void> {
  const tables = storedTables(d);
  const changes = listChanges(toLists(document.cars), toLists(target.cars));
  for (const kind of TAKEOUT_KINDS) {
    const gone = changes[kind].removed.map((record) => stored(ids[kind], record.id));
    await tables[kind].bulkDelete(gone);
  }

  const written = <T>({ added, updated }: { added: T[]; updated: T[] }) => [...added, ...updated];
  const picturesOf = (photo: TakeoutPhoto): Pictures => {
    const here = pictures.get(photo.id);
    if (here) return here;
    const [full, thumb] = [files.get(photo.file), files.get(photo.thumbnail)];
    if (!full || !thumb) throw new Error("The picture of a photo is missing: " + photo.file);
    return { full: asJpeg(full), thumb: asJpeg(thumb) };
  };
  // In an order in which what a record points at is stored before it. Two things
  // can't be: the modifications a modification needs, and a car's cover photo.
  await store(tables.cars, written(changes.cars), ids.cars, (car) => carRow(car, ids));
  await store(tables.mods, written(changes.mods), ids.mods, (mod) => modRow(mod, ids));
  await store(tables.recurring, written(changes.recurring), ids.recurring, (recurring) => recurringRow(recurring, ids));
  await store(tables.services, written(changes.services), ids.services, (service) => serviceRow(service, ids));
  await store(tables.costs, written(changes.costs), ids.costs, (cost) => costRow(cost, ids));
  await store(tables.photos, written(changes.photos), ids.photos, (photo) => photoRow(photo, picturesOf(photo), ids));
  await store(tables.readings, written(changes.readings), ids.readings, (reading) => readingRow(reading, ids));
  // Those two are set now that everything has its number.
  for (const mod of written(changes.mods)) {
    if (mod.needs.length > 0) await tables.mods.update(stored(ids.mods, mod.id), { dependsOn: needsOf(mod.needs, ids.mods) });
  }
  for (const car of written(changes.cars)) {
    if (car.coverPhoto !== undefined)
      await tables.cars.update(stored(ids.cars, car.id), { coverPhotoId: stored(ids.photos, car.coverPhoto) });
  }

  for (const kind of TERM_KINDS) {
    const names = changesBetween(document.savedLists[kind], target.savedLists[kind], savedName(kind).id);
    const known = (name: string) => d.terms.where("[kind+key]").equals([kind, nameKey(name)]);
    for (const { name } of names.removed) await known(name).delete();
    for (const saved of written(names)) {
      // a name both have stays the one row it is, whatever the spelling
      if ((await known(saved.name).modify(termRow(kind, saved))) === 0) await d.terms.add(termRow(kind, saved));
    }
  }
  const settings = changesBetween(document.settings, target.settings, SETTING.id);
  await tables.settings.bulkDelete(settings.removed.map((setting) => setting.name));
  await tables.settings.bulkPut(written(settings).map(settingRow));
  await d.deleted.clear();
  await d.deleted.bulkPut(target.deleted.map(deletedRow));
}

/**
 * Brings the takeout in, all of it or (if anything fails) none of it: "merge"
 * joins it with what is here, "replace" leaves only what it says. `files` are
 * the files that came with it, by path. Returns what changed.
 */
export function importTakeout(
  document: TakeoutDocument,
  files: ReadonlyMap<string, Blob>,
  mode: ImportMode,
  d = db,
): Promise<ImportPreview> {
  return d.transaction("rw", d.tables, async (tx) => {
    // the records keep the ids and times they come with; stamping them "now" would send them back as changes next time
    writeAsGiven(tx);
    const { local, target, preview } = await planImport(document, (path) => files.has(path), mode, d);
    await turnInto(d, local, target, files);
    return preview;
  });
}

/** When this device last made a takeout: the time, null when it never did, undefined while loading. */
export function useLastTakeout(): number | null | undefined {
  return useLiveQuery(async () => {
    const marked = await db.settings.get(LAST_TAKEOUT);
    return marked ? Number(marked.value) : null;
  }, []);
}

/** Remembers that a takeout was made just now. */
export async function markTakeoutDone(d = db): Promise<void> {
  await d.settings.put({ key: LAST_TAKEOUT, value: String(Date.now()) });
}
