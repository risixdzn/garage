// A record as storage keeps it (its own numbers for ids, times as numbers)
// and as a takeout writes it (ids that hold on any device, times a person can
// read), one way and the other. The fields are listed in the order the file
// shows them.
import type { Car } from "@/domain/car";
import type { Cost, Recurring } from "@/domain/costs";
import type { Reading, Service } from "@/domain/mileage";
import type { Mod } from "@/domain/mod";
import type { Photo } from "@/domain/photo";
import type {
  InCar,
  TakeoutCarFields,
  TakeoutCost,
  TakeoutDeleted,
  TakeoutKind,
  TakeoutMod,
  TakeoutName,
  TakeoutPhoto,
  TakeoutReading,
  TakeoutRecurring,
  TakeoutService,
  TakeoutSetting,
} from "@/domain/takeout";
import { cleanName, nameKey, type TermDraft, type TermKind } from "@/domain/terms";
import type { Deleted, Stored, StoredSetting } from "./stamps";

/** For each kind of record, the id the takeout uses by the id storage uses. */
export type Uids = Record<TakeoutKind, Map<number, string>>;
/** The other way round. */
export type Ids = Record<TakeoutKind, Map<string, number>>;

/** A row that is about to be stored; storage numbers it. */
export type Row<T> = Omit<Stored<T>, "id">;

/** A time the way a takeout writes it. */
export const iso = (time: number) => new Date(time).toISOString();

/** What the record points at, if that is still there. */
function uidOf(uids: Map<number, string>, id: number | undefined): string | undefined {
  return id === undefined ? undefined : uids.get(id);
}

function idOf(ids: Map<string, number>, uid: string | undefined): number | undefined {
  return uid === undefined ? undefined : ids.get(uid);
}

/** The number storage gave something that is stored by now (what a record points at is stored before it). */
export function stored(ids: Map<string, number>, uid: string): number {
  const id = ids.get(uid);
  if (id === undefined) throw new Error("The takeout points at a record that is not in it: " + uid);
  return id;
}

export function carRecord(car: Stored<Car>, uids: Uids): TakeoutCarFields {
  return {
    id: car.uid,
    name: car.name,
    make: car.make,
    model: car.model,
    year: car.year,
    engine: car.engine,
    displacement: car.displacement,
    power: car.power,
    fuel: car.fuel,
    transmission: car.transmission,
    drivetrain: car.drivetrain,
    color: car.color,
    purchaseDate: car.purchaseDate,
    purchasePrice: car.purchasePrice,
    notes: car.notes,
    coverPhoto: uidOf(uids.photos, car.coverPhotoId),
    serviceInterval: car.serviceInterval && { everyKm: car.serviceInterval.everyKm, everyMonths: car.serviceInterval.everyMonths },
    createdAt: iso(car.createdAt),
    updatedAt: iso(car.updatedAt),
  };
}

/** The cover is left to be set once the photos are stored (see `importTakeout`), unless it is there already. */
export function carRow(car: TakeoutCarFields, ids: Ids): Row<Car> {
  return {
    uid: car.id,
    name: car.name,
    make: car.make,
    model: car.model,
    year: car.year,
    engine: car.engine,
    displacement: car.displacement,
    power: car.power,
    fuel: car.fuel,
    transmission: car.transmission,
    drivetrain: car.drivetrain,
    color: car.color,
    purchaseDate: car.purchaseDate,
    purchasePrice: car.purchasePrice,
    notes: car.notes,
    coverPhotoId: idOf(ids.photos, car.coverPhoto),
    serviceInterval: car.serviceInterval,
    createdAt: Date.parse(car.createdAt),
    updatedAt: Date.parse(car.updatedAt),
  };
}

export function modRecord(mod: Stored<Mod>, uids: Uids): TakeoutMod {
  return {
    id: mod.uid,
    name: mod.name,
    brand: mod.brand,
    category: mod.category,
    priority: mod.priority,
    status: mod.status,
    dates: { planned: mod.dates.planned, bought: mod.dates.bought, installed: mod.dates.installed },
    expenses: mod.expenses.map(({ label, amount }) => ({ label, amount })),
    estimate: mod.estimate,
    notes: mod.notes,
    links: mod.links.map(({ url, label }) => ({ url, label })),
    needs: needsOf(mod.dependsOn, uids.mods),
    createdAt: iso(mod.createdAt),
    updatedAt: iso(mod.updatedAt),
  };
}

/** What it needs is left to be set once all the modifications are stored, unless those are there already. */
export function modRow(mod: InCar<TakeoutMod>, ids: Ids): Row<Mod> {
  return {
    uid: mod.id,
    carId: stored(ids.cars, mod.car),
    name: mod.name,
    brand: mod.brand,
    category: mod.category,
    priority: mod.priority,
    status: mod.status,
    dates: mod.dates,
    expenses: mod.expenses,
    estimate: mod.estimate,
    notes: mod.notes,
    links: mod.links,
    dependsOn: needsOf(mod.needs, ids.mods),
    createdAt: Date.parse(mod.createdAt),
    updatedAt: Date.parse(mod.updatedAt),
  };
}

/** The needed modifications under their other ids, without the ones that are not there. */
export function needsOf<From, To>(needs: readonly From[], others: Map<From, To>): To[] {
  return needs.map((need) => others.get(need)).filter((need) => need !== undefined);
}

export function costRecord(cost: Stored<Cost>, uids: Uids): TakeoutCost {
  return {
    id: cost.uid,
    type: cost.type,
    amount: cost.amount,
    date: cost.date,
    note: cost.note,
    liters: cost.liters,
    km: cost.km,
    recurringCost: uidOf(uids.recurring, cost.recurringId),
    due: cost.due,
    skipped: cost.skipped,
    createdAt: iso(cost.createdAt),
    updatedAt: iso(cost.updatedAt),
  };
}

export function costRow(cost: InCar<TakeoutCost>, ids: Ids): Row<Cost> {
  return {
    uid: cost.id,
    carId: stored(ids.cars, cost.car),
    type: cost.type,
    amount: cost.amount,
    date: cost.date,
    note: cost.note,
    liters: cost.liters,
    km: cost.km,
    recurringId: cost.recurringCost === undefined ? undefined : stored(ids.recurring, cost.recurringCost),
    due: cost.due,
    skipped: cost.skipped,
    createdAt: Date.parse(cost.createdAt),
    updatedAt: Date.parse(cost.updatedAt),
  };
}

export function recurringRecord(recurring: Stored<Recurring>): TakeoutRecurring {
  return {
    id: recurring.uid,
    type: recurring.type,
    amount: recurring.amount,
    months: recurring.months,
    start: recurring.start,
    end: recurring.end,
    since: recurring.since,
    note: recurring.note,
    createdAt: iso(recurring.createdAt),
    updatedAt: iso(recurring.updatedAt),
  };
}

export function recurringRow(recurring: InCar<TakeoutRecurring>, ids: Ids): Row<Recurring> {
  return {
    uid: recurring.id,
    carId: stored(ids.cars, recurring.car),
    type: recurring.type,
    amount: recurring.amount,
    months: recurring.months,
    start: recurring.start,
    end: recurring.end,
    since: recurring.since,
    note: recurring.note,
    createdAt: Date.parse(recurring.createdAt),
    updatedAt: Date.parse(recurring.updatedAt),
  };
}

export function readingRecord(reading: Stored<Reading>, uids: Uids): TakeoutReading {
  return {
    id: reading.uid,
    date: reading.date,
    km: reading.km,
    modification: uidOf(uids.mods, reading.modId),
    service: uidOf(uids.services, reading.serviceId),
    cost: uidOf(uids.costs, reading.costId),
    createdAt: iso(reading.createdAt),
    updatedAt: iso(reading.updatedAt),
  };
}

export function readingRow(reading: InCar<TakeoutReading>, ids: Ids): Row<Reading> {
  return {
    uid: reading.id,
    carId: stored(ids.cars, reading.car),
    date: reading.date,
    km: reading.km,
    modId: reading.modification === undefined ? undefined : stored(ids.mods, reading.modification),
    serviceId: reading.service === undefined ? undefined : stored(ids.services, reading.service),
    costId: reading.cost === undefined ? undefined : stored(ids.costs, reading.cost),
    createdAt: Date.parse(reading.createdAt),
    updatedAt: Date.parse(reading.updatedAt),
  };
}

export function serviceRecord(service: Stored<Service>): TakeoutService {
  return {
    id: service.uid,
    date: service.date,
    km: service.km,
    notes: service.notes,
    createdAt: iso(service.createdAt),
    updatedAt: iso(service.updatedAt),
  };
}

export function serviceRow(service: InCar<TakeoutService>, ids: Ids): Row<Service> {
  return {
    uid: service.id,
    carId: stored(ids.cars, service.car),
    date: service.date,
    km: service.km,
    notes: service.notes,
    createdAt: Date.parse(service.createdAt),
    updatedAt: Date.parse(service.updatedAt),
  };
}

/** Where its picture and small copy go in the takeout is decided for all photos together (`placePhotos`). */
export function photoRecord(photo: Stored<Photo>, uids: Uids): Omit<TakeoutPhoto, "file" | "thumbnail"> {
  return {
    id: photo.uid,
    modification: uidOf(uids.mods, photo.modId),
    width: photo.width,
    height: photo.height,
    createdAt: iso(photo.createdAt),
    updatedAt: iso(photo.updatedAt),
  };
}

export function photoRow(photo: InCar<TakeoutPhoto>, pictures: Pick<Photo, "full" | "thumb">, ids: Ids): Row<Photo> {
  return {
    uid: photo.id,
    carId: stored(ids.cars, photo.car),
    modId: photo.modification === undefined ? undefined : stored(ids.mods, photo.modification),
    full: pictures.full,
    thumb: pictures.thumb,
    width: photo.width,
    height: photo.height,
    createdAt: Date.parse(photo.createdAt),
    updatedAt: Date.parse(photo.updatedAt),
  };
}

export function nameRecord(term: Pick<TermDraft, "name" | "usedAt">): TakeoutName {
  return { name: term.name, usedAt: iso(term.usedAt) };
}

/** The name is tidied the way the app tidies what is typed; a file written by hand may not have. */
export function termRow(kind: TermKind, saved: TakeoutName): TermDraft {
  return { kind, name: cleanName(saved.name), key: nameKey(saved.name), usedAt: Date.parse(saved.usedAt) };
}

export function settingRecord(setting: StoredSetting): TakeoutSetting {
  return { name: setting.key, value: setting.value, updatedAt: iso(setting.updatedAt) };
}

export function settingRow(setting: TakeoutSetting): StoredSetting {
  return { key: setting.name, value: setting.value, updatedAt: Date.parse(setting.updatedAt) };
}

export function deletedRecord(deleted: Deleted): TakeoutDeleted {
  return { id: deleted.uid, deletedAt: iso(deleted.deletedAt) };
}

export function deletedRow(deleted: TakeoutDeleted): Deleted {
  return { uid: deleted.id, deletedAt: Date.parse(deleted.deletedAt) };
}
