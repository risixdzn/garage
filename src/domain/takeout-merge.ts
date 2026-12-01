// Joining two takeouts into one, and telling what differs between two. Two
// devices that pass their takeouts back and forth end up with the same garage:
// of a record both have, the copy changed last stays; what one deleted is
// deleted on the other too, unless it was changed there after that.
import {
  TAKEOUT_FORMAT,
  TAKEOUT_KINDS,
  fromLists,
  perList,
  settingUid,
  termUid,
  toLists,
  type ChangeCount,
  type ImportPreview,
  type InCar,
  type TakeoutCarFields,
  type TakeoutCost,
  type TakeoutDeleted,
  type TakeoutDocument,
  type TakeoutKind,
  type TakeoutLists,
  type TakeoutName,
  type TakeoutReading,
  type TakeoutRecord,
  type TakeoutSetting,
} from "./takeout";
import { TERM_KINDS, type TermKind } from "./terms";

/** How to tell which thing something is, and when it was last changed. */
export interface Versioning<T> {
  id: (item: T) => string;
  changedAt: (item: T) => string;
}

export const RECORD: Versioning<TakeoutRecord> = { id: (record) => record.id, changedAt: (record) => record.updatedAt };
export const SETTING: Versioning<TakeoutSetting> = { id: (setting) => settingUid(setting.name), changedAt: (setting) => setting.updatedAt };
const DELETION: Versioning<TakeoutDeleted> = { id: (deleted) => deleted.id, changedAt: (deleted) => deleted.deletedAt };

export function savedName(kind: TermKind): Versioning<TakeoutName> {
  return { id: (saved) => termUid(kind, saved.name), changedAt: (saved) => saved.usedAt };
}

function inOrder(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** The parts of a garage, in any order. */
export interface TakeoutParts {
  exportedAt: string;
  lists: TakeoutLists;
  savedLists: Record<TermKind, TakeoutName[]>;
  settings: TakeoutSetting[];
  deleted: TakeoutDeleted[];
}

/** The document of a garage. Everything in it is put in an order that depends on nothing but itself, so the same garage always gives the same document. */
export function takeoutOf({ exportedAt, lists, savedLists, settings, deleted }: TakeoutParts): TakeoutDocument {
  return {
    app: "Garage",
    format: TAKEOUT_FORMAT,
    exportedAt,
    cars: fromLists(lists),
    // the most recently used first, as the app offers them
    savedLists: perList((kind) =>
      [...savedLists[kind]].sort(
        (a, b) => Date.parse(b.usedAt) - Date.parse(a.usedAt) || inOrder(termUid(kind, a.name), termUid(kind, b.name)),
      ),
    ),
    settings: [...settings].sort((a, b) => inOrder(a.name, b.name)),
    deleted: [...deleted].sort((a, b) => inOrder(a.id, b.id)),
  };
}

/** Something's fields as text that is the same in whatever order they are written. */
function asText(item: unknown): string {
  const sorted = (_key: string, value: unknown): unknown =>
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([one], [other]) => inOrder(one, other)))
      : value;
  return JSON.stringify(item, sorted);
}

/**
 * Of two copies, the one that stays: the one changed last. Two changed at the
 * same moment must not each stay on its own device, so something other than
 * whose they are decides: the copy that says more stays (one that lost its
 * cover because the photo did not come along must not take the cover away
 * from the device that has it), and then the one whose text comes last.
 */
function later<T>(a: T, b: T, { changedAt }: Versioning<T>): T {
  const byTime = Date.parse(changedAt(a)) - Date.parse(changedAt(b));
  if (byTime !== 0) return byTime > 0 ? a : b;
  const [textA, textB] = [asText(a), asText(b)];
  if (textA.length !== textB.length) return textA.length > textB.length ? a : b;
  return textA > textB ? a : b;
}

/** Of each thing, the copy that stays. */
function newest<T>(local: readonly T[], incoming: readonly T[], versioning: Versioning<T>): Map<string, T> {
  const byId = new Map(local.map((item) => [versioning.id(item), item]));
  for (const item of incoming) {
    const mine = byId.get(versioning.id(item));
    byId.set(versioning.id(item), mine ? later(mine, item, versioning) : item);
  }
  return byId;
}

/** What a payment is the only one of: its recurring cost's payment for a due day. */
function paymentOf(cost: TakeoutCost): string | undefined {
  return cost.recurringCost === undefined || cost.due === undefined ? undefined : cost.recurringCost + " " + cost.due;
}

/** What a reading is the only one of: the modification, service or cost it was logged with. */
function loggedWith(reading: TakeoutReading): string | undefined {
  if (reading.modification !== undefined) return "modification " + reading.modification;
  if (reading.service !== undefined) return "service " + reading.service;
  return reading.cost === undefined ? undefined : "cost " + reading.cost;
}

/**
 * The records with one copy of each thing there can only be one of (`thing`
 * says which; undefined for a record that is a thing of its own): the copy
 * that stays. The others are `extra`, as deleted when the kept one was last
 * changed, so that they don't come back from a device that still has them.
 */
function onePer<T extends TakeoutRecord>(
  records: readonly T[],
  thing: (record: T) => string | undefined,
): { kept: T[]; extra: TakeoutDeleted[] } {
  const staying = new Map<string, T>();
  for (const record of records) {
    const key = thing(record);
    if (key === undefined) continue;
    const other = staying.get(key);
    staying.set(key, other ? later(other, record, RECORD) : record);
  }
  const kept: T[] = [];
  const extra: TakeoutDeleted[] = [];
  for (const record of records) {
    const key = thing(record);
    const stays = key === undefined ? record : staying.get(key);
    if (stays === undefined || stays === record) kept.push(record);
    else extra.push({ id: record.id, deletedAt: stays.updatedAt });
  }
  return { kept, extra };
}

/**
 * The lists without what can't stay once something else is gone, the way the
 * app leaves things when it deletes: a record goes with its car, a payment
 * with its recurring cost, a photo with its modification, a reading with the
 * modification, service or cost it was logged with; a modification stops
 * needing one that is gone, and a car loses a cover that is gone or is not a
 * photo of it. And what the app keeps one of, there is one of: two devices can
 * each settle the same payment of a recurring cost, or log a reading with the
 * same modification, and joined that would be two (`extra` are the copies
 * left out, see `onePer`).
 */
export function consistent(lists: TakeoutLists): { lists: TakeoutLists; extra: TakeoutDeleted[] } {
  const among = (records: readonly TakeoutRecord[]) => {
    const ids = new Set(records.map((record) => record.id));
    return (id: string | undefined) => id === undefined || ids.has(id);
  };
  const isCar = among(lists.cars);
  const mods = lists.mods.filter((mod) => isCar(mod.car));
  const isMod = among(mods);
  const recurring = lists.recurring.filter((each) => isCar(each.car));
  const isRecurring = among(recurring);
  const services = lists.services.filter((service) => isCar(service.car));
  const isService = among(services);
  const costs = onePer<InCar<TakeoutCost>>(
    lists.costs.filter((cost) => isCar(cost.car) && isRecurring(cost.recurringCost)),
    paymentOf,
  );
  const isCost = among(costs.kept);
  const photos = lists.photos.filter((photo) => isCar(photo.car) && isMod(photo.modification));
  const hasCover = (car: TakeoutCarFields) =>
    car.coverPhoto === undefined || photos.some((photo) => photo.id === car.coverPhoto && photo.car === car.id);
  const readings = onePer<InCar<TakeoutReading>>(
    lists.readings.filter(
      (reading) => isCar(reading.car) && isMod(reading.modification) && isService(reading.service) && isCost(reading.cost),
    ),
    loggedWith,
  );
  return {
    lists: {
      cars: lists.cars.map((car) => (hasCover(car) ? car : { ...car, coverPhoto: undefined })),
      mods: mods.map((mod) => (mod.needs.every(isMod) ? mod : { ...mod, needs: mod.needs.filter(isMod) })),
      costs: costs.kept,
      recurring,
      readings: readings.kept,
      services,
      photos,
    },
    extra: [...costs.extra, ...readings.extra],
  };
}

/** The garage that has what both have: the same one whichever of the two is this device's, but for when it was taken out. */
export function mergeTakeouts(local: TakeoutDocument, incoming: TakeoutDocument): TakeoutDocument {
  const deletions = newest(local.deleted, incoming.deleted, DELETION);
  // something deleted stays deleted unless a copy of it was changed after that
  const join = <T>(mine: readonly T[], theirs: readonly T[], versioning: Versioning<T>): T[] =>
    [...newest(mine, theirs, versioning).values()].filter((item) => {
      const deleted = deletions.get(versioning.id(item));
      return !deleted || Date.parse(versioning.changedAt(item)) > Date.parse(deleted.deletedAt);
    });
  const mine = toLists(local.cars);
  const theirs = toLists(incoming.cars);
  const { lists, extra } = consistent({
    cars: join(mine.cars, theirs.cars, RECORD),
    mods: join(mine.mods, theirs.mods, RECORD),
    costs: join(mine.costs, theirs.costs, RECORD),
    recurring: join(mine.recurring, theirs.recurring, RECORD),
    readings: join(mine.readings, theirs.readings, RECORD),
    services: join(mine.services, theirs.services, RECORD),
    photos: join(mine.photos, theirs.photos, RECORD),
  });
  const savedLists = perList((kind) => join(local.savedLists[kind], incoming.savedLists[kind], savedName(kind)));
  const settings = join(local.settings, incoming.settings, SETTING);
  // a copy left out was changed after any earlier deletion of it, or it would not have been in the lists
  for (const copy of extra) deletions.set(copy.id, copy);
  // a deletion is remembered for as long as the thing is gone
  const kept = new Set([
    ...TAKEOUT_KINDS.flatMap((kind) => lists[kind].map(RECORD.id)),
    ...TERM_KINDS.flatMap((kind) => savedLists[kind].map(savedName(kind).id)),
    ...settings.map(SETTING.id),
  ]);
  return takeoutOf({
    exportedAt: local.exportedAt,
    lists,
    savedLists,
    settings,
    deleted: [...deletions.values()].filter((deleted) => !kept.has(deleted.id)),
  });
}

/**
 * The garage a device holds once `incoming` has replaced `local`: what
 * `incoming` says, except that whatever this device had deleted counts as
 * changed `now`. The deletion may have reached other devices already, and
 * only a change after it brings the thing back there too. Everything else
 * keeps its time, so that what was changed elsewhere since still wins.
 */
export function restoreTakeout(local: TakeoutDocument, incoming: TakeoutDocument, now: string): TakeoutDocument {
  const deletedHere = new Set(local.deleted.map(DELETION.id));
  const back = <T>(items: readonly T[], { id }: Versioning<T>, changedNow: (item: T) => T): T[] =>
    items.map((item) => (deletedHere.has(id(item)) ? changedNow(item) : item));
  const records = <T extends TakeoutRecord>(of: readonly T[]) => back(of, RECORD, (record) => ({ ...record, updatedAt: now }));
  const lists = toLists(incoming.cars);
  return takeoutOf({
    exportedAt: incoming.exportedAt,
    lists: {
      cars: records(lists.cars),
      mods: records(lists.mods),
      costs: records(lists.costs),
      recurring: records(lists.recurring),
      readings: records(lists.readings),
      services: records(lists.services),
      photos: records(lists.photos),
    },
    savedLists: perList((kind) => back(incoming.savedLists[kind], savedName(kind), (saved) => ({ ...saved, usedAt: now }))),
    settings: back(incoming.settings, SETTING, (setting) => ({ ...setting, updatedAt: now })),
    deleted: incoming.deleted,
  });
}

/**
 * The document with its records made to fit together (see `consistent`), and
 * each saved name once: of two spellings of one name, the one used last.
 */
export function tidied(document: TakeoutDocument): TakeoutDocument {
  return takeoutOf({
    ...document,
    lists: consistent(toLists(document.cars)).lists,
    savedLists: perList((kind) => [...newest([], document.savedLists[kind], savedName(kind)).values()]),
  });
}

/** The document without these photos (their pictures did not come with it). */
export function withoutPhotos(document: TakeoutDocument, ids: ReadonlySet<string>): TakeoutDocument {
  const lists = toLists(document.cars);
  return tidied({ ...document, cars: fromLists({ ...lists, photos: lists.photos.filter((photo) => !ids.has(photo.id)) }) });
}

/** What it takes to get from one list to another. */
export interface Changes<T> {
  added: T[];
  updated: T[];
  removed: T[];
}

/** The same fields with the same values, in whatever order they are written. */
function sameFields(a: unknown, b: unknown): boolean {
  return asText(a) === asText(b);
}

/** What to add to, update in and remove from `from` to make it `to`. */
export function changesBetween<T>(
  from: readonly T[],
  to: readonly T[],
  id: (item: T) => string,
  same: (a: T, b: T) => boolean = sameFields,
): Changes<T> {
  const before = new Map(from.map((item) => [id(item), item]));
  const after = new Set(to.map(id));
  const changes: Changes<T> = { added: [], updated: [], removed: from.filter((item) => !after.has(id(item))) };
  for (const item of to) {
    const old = before.get(id(item));
    if (old === undefined) changes.added.push(item);
    else if (!same(old, item)) changes.updated.push(item);
  }
  return changes;
}

/** For each kind of record, what it takes to get from one garage to another. Where a photo's files are is not part of the photo. */
export function listChanges(from: TakeoutLists, to: TakeoutLists): { [K in TakeoutKind]: Changes<TakeoutLists[K][number]> } {
  return {
    cars: changesBetween(from.cars, to.cars, RECORD.id),
    mods: changesBetween(from.mods, to.mods, RECORD.id),
    costs: changesBetween(from.costs, to.costs, RECORD.id),
    recurring: changesBetween(from.recurring, to.recurring, RECORD.id),
    readings: changesBetween(from.readings, to.readings, RECORD.id),
    services: changesBetween(from.services, to.services, RECORD.id),
    photos: changesBetween(from.photos, to.photos, RECORD.id, (a, b) => sameFields({ ...a, ...NOWHERE }, { ...b, ...NOWHERE })),
  };
}

const NOWHERE = { file: "", thumbnail: "" };

/** How many of the settings and of the saved names are not the same in the two garages: added, changed or taken away. */
export function otherChanges(from: TakeoutDocument, to: TakeoutDocument): ImportPreview["also"] {
  const count = ({ added, updated, removed }: Changes<unknown>) => added.length + updated.length + removed.length;
  const names = TERM_KINDS.map((kind) => count(changesBetween(from.savedLists[kind], to.savedLists[kind], savedName(kind).id)));
  return {
    settings: count(changesBetween(from.settings, to.settings, SETTING.id)),
    savedNames: names.reduce((sum, each) => sum + each, 0),
  };
}

/** How many records of each kind the changes add, update and remove. */
export function countChanges(changes: Record<TakeoutKind, Changes<unknown>>): Record<TakeoutKind, ChangeCount> {
  const count = ({ added, updated, removed }: Changes<unknown>): ChangeCount => ({
    added: added.length,
    updated: updated.length,
    removed: removed.length,
  });
  return {
    cars: count(changes.cars),
    mods: count(changes.mods),
    costs: count(changes.costs),
    recurring: count(changes.recurring),
    readings: count(changes.readings),
    services: count(changes.services),
    photos: count(changes.photos),
  };
}
