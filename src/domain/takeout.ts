// The takeout: the whole garage as one file a person can read and the app can
// take back in, on this device or another. This file says what is in it and
// reads and writes it; joining two of them is in takeout-merge.ts.
import { fail, ok, type Result } from "@/lib/result";
import { carTitle, type TextSpec } from "./car";
import { COST_TYPES, type CostType } from "./costs";
import { isDay } from "./dates";
import type { ServiceInterval } from "./mileage";
import { MOD_PRIORITIES, MOD_STATUSES, type Expense, type ModLink, type ModPriority, type ModStatus, type StepDates } from "./mod";
import { nameKey, type TermKind } from "./terms";

/** Raised when the file's layout changes in a way an older app could not read. */
export const TAKEOUT_FORMAT = 1;

/**
 * What every record carries: an id that is the same on every device (the file
 * never uses a device's own numbers), and when it was made and last changed
 * (times are ISO, days are YYYY-MM-DD).
 */
export interface TakeoutRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface TakeoutMod extends TakeoutRecord {
  name: string;
  brand: string;
  category: string;
  priority: ModPriority;
  status: ModStatus;
  dates: StepDates;
  expenses: Expense[];
  estimate?: number;
  notes: string;
  links: ModLink[];
  /** The ids of the modifications it needs. */
  needs: string[];
}

export interface TakeoutCost extends TakeoutRecord {
  type: CostType;
  amount: number;
  date: string;
  note: string;
  liters?: number;
  km?: number;
  /** The id of the recurring cost it is a payment of, and the day that payment was due. */
  recurringCost?: string;
  due?: string;
  skipped?: boolean;
}

export interface TakeoutRecurring extends TakeoutRecord {
  type: CostType;
  amount: number;
  months: number[];
  start: string;
  end?: string;
  since?: string;
  note: string;
}

export interface TakeoutReading extends TakeoutRecord {
  date: string;
  km: number;
  /** The id of the modification, service or cost it was logged with. */
  modification?: string;
  service?: string;
  cost?: string;
}

export interface TakeoutService extends TakeoutRecord {
  date: string;
  km?: number;
  notes: string;
}

export interface TakeoutPhoto extends TakeoutRecord {
  /** Where the picture and its small copy are, next to garage.json. */
  file: string;
  thumbnail: string;
  /** The id of the modification it shows; absent for a photo of the car itself. */
  modification?: string;
  width: number;
  height: number;
}

export interface TakeoutCar extends TakeoutRecord, Partial<Record<TextSpec, string>> {
  name: string;
  make: string;
  model: string;
  year?: number;
  notes: string;
  purchaseDate?: string;
  purchasePrice?: number;
  /** The id of the photo chosen as its cover. */
  coverPhoto?: string;
  serviceInterval?: ServiceInterval;
  modifications: TakeoutMod[];
  costs: TakeoutCost[];
  recurringCosts: TakeoutRecurring[];
  readings: TakeoutReading[];
  services: TakeoutService[];
  photos: TakeoutPhoto[];
}

/** A remembered name and when it was last used. */
export interface TakeoutName {
  name: string;
  usedAt: string;
}

/** Something chosen in Settings, under the name the app keeps it by. */
export interface TakeoutSetting {
  name: string;
  value: string;
  updatedAt: string;
}

/** Something that was deleted, so that the deletion reaches the other devices too. */
export interface TakeoutDeleted {
  id: string;
  deletedAt: string;
}

/** garage.json, exactly. */
export interface TakeoutDocument {
  app: "Garage";
  format: number;
  exportedAt: string;
  cars: TakeoutCar[];
  savedLists: Record<TermKind, TakeoutName[]>;
  settings: TakeoutSetting[];
  deleted: TakeoutDeleted[];
}

/**
 * Why a file can't be taken in: it is not a takeout of this app, a newer
 * version of the app made it, or it is one but something in it is wrong or cut
 * short (`where` then says where, in the file's own terms: "cars[0].costs[2].amount").
 */
export interface TakeoutProblem {
  kind: "notGarage" | "newerFormat" | "damaged";
  where?: string;
}

/** The kinds of record a takeout counts when it is brought in. */
export const TAKEOUT_KINDS = ["cars", "mods", "costs", "recurring", "readings", "services", "photos"] as const;
export type TakeoutKind = (typeof TAKEOUT_KINDS)[number];

/** "merge" joins the file with what is on the device; "replace" makes the device what the file says. */
export type ImportMode = "merge" | "replace";

export interface ChangeCount {
  added: number;
  updated: number;
  /** Records on this device that the import deletes. */
  removed: number;
}

/** What bringing a takeout in changes on this device. */
export interface ImportPreview {
  exportedAt: string;
  changes: Record<TakeoutKind, ChangeCount>;
  /** Photos the file lists whose pictures did not come with it; they are left out. */
  missingPhotos: number;
  /** What else changes on this device: how many of its settings and of its saved names are added, changed or taken away. */
  also: { settings: number; savedNames: number };
}

/** The setting that says which currency the garage's amounts are in. */
const CURRENCY = "currency";

/**
 * The settings that are about the garage and so go where it goes: how its
 * money is counted. The others (language, units) are how one device shows
 * things, and stay on it.
 */
const GARAGE_SETTINGS: readonly string[] = [CURRENCY, "monthlyBudget"];

export function isGarageSetting(name: string): boolean {
  return GARAGE_SETTINGS.includes(name);
}

/** The time of something nobody chose: any choice, whenever it was made, is newer. */
const NEVER_CHOSEN = new Date(0).toISOString();

/** Whether the setting is the currency of a device that never chose one: it says what that device's amounts are in, no more. */
export function isUnchosenCurrency(setting: TakeoutSetting): boolean {
  return setting.name === CURRENCY && setting.updatedAt === NEVER_CHOSEN;
}

/**
 * The document saying which currency its amounts are in, also when none was
 * chosen: amounts are bare numbers, and a garage kept in reais must not show
 * as dollars on a device that would pick dollars by itself. `shown` is the
 * currency this device shows when left to pick. Having gone back to
 * "automatic" counts as choosing that currency at that moment, so it is said
 * in place of the deletion of the old choice.
 */
export function withCurrency(document: TakeoutDocument, shown: string): TakeoutDocument {
  if (document.settings.some((setting) => setting.name === CURRENCY)) return document;
  const madeAutomatic = document.deleted.find((deleted) => deleted.id === settingUid(CURRENCY));
  const currency = { name: CURRENCY, value: shown, updatedAt: madeAutomatic ? madeAutomatic.deletedAt : NEVER_CHOSEN };
  return {
    ...document,
    settings: [...document.settings, currency],
    deleted: document.deleted.filter((deleted) => deleted !== madeAutomatic),
  };
}

/** The id a remembered name goes by: the list it is on and the name, however it is spelled. */
export function termUid(kind: TermKind, name: string): string {
  return "term:" + kind + ":" + nameKey(name);
}

/** The id a setting goes by. */
export function settingUid(name: string): string {
  return "setting:" + name;
}

/** Something for each of the saved lists. */
export function perList<T>(of: (kind: TermKind) => T): Record<TermKind, T> {
  return { brand: of("brand"), category: of("category"), expenseLabel: of("expenseLabel"), linkLabel: of("linkLabel"), make: of("make") };
}

// ——— The same records as plain lists ———
// The file keeps everything of a car inside the car, which is how a person
// reads it. To compare and join garages it is easier to have each kind of
// record in one list, every record saying which car it is in.

export type InCar<T> = T & { car: string };

export type TakeoutCarFields = Omit<TakeoutCar, "modifications" | "costs" | "recurringCosts" | "readings" | "services" | "photos">;

export interface TakeoutLists {
  cars: TakeoutCarFields[];
  mods: InCar<TakeoutMod>[];
  costs: InCar<TakeoutCost>[];
  recurring: InCar<TakeoutRecurring>[];
  readings: InCar<TakeoutReading>[];
  services: InCar<TakeoutService>[];
  photos: InCar<TakeoutPhoto>[];
}

export function toLists(cars: readonly TakeoutCar[]): TakeoutLists {
  const inCars = <T>(pick: (car: TakeoutCar) => T[]): InCar<T>[] =>
    cars.flatMap((car) => pick(car).map((record) => ({ ...record, car: car.id })));
  return {
    cars: cars.map(
      ({
        modifications: _mods,
        costs: _costs,
        recurringCosts: _recurring,
        readings: _readings,
        services: _services,
        photos: _photos,
        ...car
      }) => car,
    ),
    mods: inCars((car) => car.modifications),
    costs: inCars((car) => car.costs),
    recurring: inCars((car) => car.recurringCosts),
    readings: inCars((car) => car.readings),
    services: inCars((car) => car.services),
    photos: inCars((car) => car.photos),
  };
}

/** Oldest first. Records made at the same moment go by their id, so that every device lists them the same way. */
function byAge(a: TakeoutRecord, b: TakeoutRecord): number {
  return Date.parse(a.createdAt) - Date.parse(b.createdAt) || (a.id < b.id ? -1 : 1);
}

/** The cars with everything of theirs inside, oldest first. A record whose car is not in the lists is left out. */
export function fromLists(lists: TakeoutLists): TakeoutCar[] {
  const ofCar = <T extends TakeoutRecord>(records: readonly InCar<T>[], id: string) =>
    records
      .filter((record) => record.car === id)
      .map(({ car: _car, ...record }) => record)
      .sort(byAge);
  return [...lists.cars].sort(byAge).map((car) => ({
    ...car,
    modifications: ofCar(lists.mods, car.id),
    costs: ofCar(lists.costs, car.id),
    recurringCosts: ofCar(lists.recurring, car.id),
    readings: ofCar(lists.readings, car.id),
    services: ofCar(lists.services, car.id),
    photos: ofCar(lists.photos, car.id),
  }));
}

// ——— Where the photos go ———

/** Letters and digits only, for a name that any phone or computer accepts as a file's. */
function fileName(name: string, fallback: string): string {
  return (
    nameKey(name)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || fallback
  );
}

/** `name`, or the first of "name-2", "name-3"… that is not taken yet; takes it. */
function untaken(name: string, taken: Set<string>): string {
  let free = name;
  for (let n = 2; taken.has(free); n++) free = name + "-" + n;
  taken.add(free);
  return free;
}

/** A photo that has not been given its place in the takeout yet. */
export type UnplacedPhoto = InCar<Omit<TakeoutPhoto, "file" | "thumbnail">>;

/**
 * The photos with the paths of their picture and small copy: a folder per
 * car, and the file named after the modification it shows, or after the day
 * it was added ("photos/civic/coilovers-2.jpg"). The same garage always gets
 * the same paths.
 */
export function placePhotos(
  cars: readonly TakeoutCarFields[],
  mods: readonly Pick<TakeoutMod, "id" | "name">[],
  photos: readonly UnplacedPhoto[],
): InCar<TakeoutPhoto>[] {
  const folders = new Set<string>();
  const folderOf = new Map([...cars].sort(byAge).map((car) => [car.id, untaken(fileName(carTitle(car), "car"), folders)]));
  const modName = new Map(mods.map((mod) => [mod.id, mod.name]));
  const files = new Set<string>();
  return [...photos].sort(byAge).map((photo) => {
    const shows = photo.modification === undefined ? undefined : modName.get(photo.modification);
    const name = shows === undefined ? photo.createdAt.slice(0, 10) : fileName(shows, "modification");
    const path = untaken(folderOf.get(photo.car) + "/" + name, files) + ".jpg";
    return { ...photo, file: "photos/" + path, thumbnail: "thumbnails/" + path };
  });
}

// ——— Writing and reading garage.json ———

/** The document as the text of garage.json. */
export function writeTakeout(document: TakeoutDocument): string {
  return JSON.stringify(document, null, 2) + "\n";
}

/** Thrown while reading a document when something in it is not what it should be; `where` is the place. Never leaves this file. */
class Damaged extends Error {
  constructor(readonly where: string) {
    super("Damaged takeout at " + where);
  }
}

/** Gives the value back as what it should be, or throws Damaged. */
type Read<T> = (value: unknown, where: string) => T;

const text: Read<string> = (value, where) => {
  if (typeof value !== "string") throw new Damaged(where);
  return value;
};

const number: Read<number> = (value, where) => {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Damaged(where);
  return value;
};

const flag: Read<boolean> = (value, where) => {
  if (typeof value !== "boolean") throw new Damaged(where);
  return value;
};

// Browsers don't agree on what is a date (one takes the 31st of February for
// the 3rd of March, or "Nov 1 2026" for midnight wherever it happens to be),
// and a takeout has to mean the same on every device. So a day is one that is
// on the calendar, and a time is written the one way the app writes it.

const day: Read<string> = (value, where) => {
  const read = text(value, where);
  if (!isDay(read)) throw new Damaged(where);
  const [year, month, date] = read.split("-").map(Number);
  const found = new Date(Date.UTC(year, month - 1, date));
  if (found.getUTCMonth() !== month - 1 || found.getUTCDate() !== date) throw new Damaged(where);
  return read;
};

const time: Read<string> = (value, where) => {
  const read = text(value, where);
  const parsed = Date.parse(read);
  if (Number.isNaN(parsed) || new Date(parsed).toISOString() !== read) throw new Damaged(where);
  return read;
};

const monthOfYear: Read<number> = (value, where) => {
  const read = number(value, where);
  if (!Number.isInteger(read) || read < 1 || read > 12) throw new Damaged(where);
  return read;
};

function oneOf<T extends string>(options: readonly T[]): Read<T> {
  return (value, where) => {
    const found = options.find((option) => option === value);
    if (found === undefined) throw new Damaged(where);
    return found;
  };
}

/** A field that may be left out (or null, which is how JSON writes "nothing"). */
function optional<T>(read: Read<T>): Read<T | undefined> {
  return (value, where) => (value === undefined || value === null ? undefined : read(value, where));
}

function listOf<T>(read: Read<T>): Read<T[]> {
  return (value, where) => {
    if (!Array.isArray(value)) throw new Damaged(where);
    return value.map((item: unknown, i) => read(item, where + "[" + i + "]"));
  };
}

/** Reads one field of an object. */
type Field = <T>(key: string, read: Read<T>) => T;

function fieldsOf(value: unknown, where: string): Field {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Damaged(where);
  const fields = new Map<string, unknown>(Object.entries(value));
  return (key, read) => read(fields.get(key), where === "" ? key : where + "." + key);
}

const expense: Read<Expense> = (value, where) => {
  const field = fieldsOf(value, where);
  return { label: field("label", text), amount: field("amount", number) };
};

const link: Read<ModLink> = (value, where) => {
  const field = fieldsOf(value, where);
  return { url: field("url", text), label: field("label", text) };
};

const stepDates: Read<StepDates> = (value, where) => {
  const field = fieldsOf(value, where);
  return { planned: field("planned", optional(day)), bought: field("bought", optional(day)), installed: field("installed", optional(day)) };
};

const serviceInterval: Read<ServiceInterval> = (value, where) => {
  const field = fieldsOf(value, where);
  return { everyKm: field("everyKm", optional(number)), everyMonths: field("everyMonths", optional(number)) };
};

// Each record is built field by field, in the order the file shows them.

const mod: Read<TakeoutMod> = (value, where) => {
  const field = fieldsOf(value, where);
  return {
    id: field("id", text),
    name: field("name", text),
    brand: field("brand", text),
    category: field("category", text),
    priority: field("priority", oneOf(MOD_PRIORITIES)),
    status: field("status", oneOf(MOD_STATUSES)),
    dates: field("dates", stepDates),
    expenses: field("expenses", listOf(expense)),
    estimate: field("estimate", optional(number)),
    notes: field("notes", text),
    links: field("links", listOf(link)),
    needs: field("needs", listOf(text)),
    createdAt: field("createdAt", time),
    updatedAt: field("updatedAt", time),
  };
};

const cost: Read<TakeoutCost> = (value, where) => {
  const field = fieldsOf(value, where);
  return {
    id: field("id", text),
    type: field("type", oneOf(COST_TYPES)),
    amount: field("amount", number),
    date: field("date", day),
    note: field("note", text),
    liters: field("liters", optional(number)),
    km: field("km", optional(number)),
    recurringCost: field("recurringCost", optional(text)),
    due: field("due", optional(day)),
    skipped: field("skipped", optional(flag)),
    createdAt: field("createdAt", time),
    updatedAt: field("updatedAt", time),
  };
};

const recurring: Read<TakeoutRecurring> = (value, where) => {
  const field = fieldsOf(value, where);
  return {
    id: field("id", text),
    type: field("type", oneOf(COST_TYPES)),
    amount: field("amount", number),
    months: field("months", listOf(monthOfYear)),
    start: field("start", day),
    end: field("end", optional(day)),
    since: field("since", optional(day)),
    note: field("note", text),
    createdAt: field("createdAt", time),
    updatedAt: field("updatedAt", time),
  };
};

const reading: Read<TakeoutReading> = (value, where) => {
  const field = fieldsOf(value, where);
  return {
    id: field("id", text),
    date: field("date", day),
    km: field("km", number),
    modification: field("modification", optional(text)),
    service: field("service", optional(text)),
    cost: field("cost", optional(text)),
    createdAt: field("createdAt", time),
    updatedAt: field("updatedAt", time),
  };
};

const service: Read<TakeoutService> = (value, where) => {
  const field = fieldsOf(value, where);
  return {
    id: field("id", text),
    date: field("date", day),
    km: field("km", optional(number)),
    notes: field("notes", text),
    createdAt: field("createdAt", time),
    updatedAt: field("updatedAt", time),
  };
};

const photo: Read<TakeoutPhoto> = (value, where) => {
  const field = fieldsOf(value, where);
  return {
    id: field("id", text),
    modification: field("modification", optional(text)),
    width: field("width", number),
    height: field("height", number),
    createdAt: field("createdAt", time),
    updatedAt: field("updatedAt", time),
    file: field("file", text),
    thumbnail: field("thumbnail", text),
  };
};

const car: Read<TakeoutCar> = (value, where) => {
  const field = fieldsOf(value, where);
  return {
    id: field("id", text),
    name: field("name", text),
    make: field("make", text),
    model: field("model", text),
    year: field("year", optional(number)),
    engine: field("engine", optional(text)),
    displacement: field("displacement", optional(text)),
    power: field("power", optional(text)),
    fuel: field("fuel", optional(text)),
    transmission: field("transmission", optional(text)),
    drivetrain: field("drivetrain", optional(text)),
    color: field("color", optional(text)),
    purchaseDate: field("purchaseDate", optional(day)),
    purchasePrice: field("purchasePrice", optional(number)),
    notes: field("notes", text),
    coverPhoto: field("coverPhoto", optional(text)),
    serviceInterval: field("serviceInterval", optional(serviceInterval)),
    createdAt: field("createdAt", time),
    updatedAt: field("updatedAt", time),
    modifications: field("modifications", listOf(mod)),
    costs: field("costs", listOf(cost)),
    recurringCosts: field("recurringCosts", listOf(recurring)),
    readings: field("readings", listOf(reading)),
    services: field("services", listOf(service)),
    photos: field("photos", listOf(photo)),
  };
};

const savedName: Read<TakeoutName> = (value, where) => {
  const field = fieldsOf(value, where);
  return { name: field("name", text), usedAt: field("usedAt", time) };
};

const savedLists: Read<Record<TermKind, TakeoutName[]>> = (value, where) => {
  const field = fieldsOf(value, where);
  return perList((kind) => field(kind, listOf(savedName)));
};

const setting: Read<TakeoutSetting> = (value, where) => {
  const field = fieldsOf(value, where);
  return { name: field("name", text), value: field("value", text), updatedAt: field("updatedAt", time) };
};

const deletion: Read<TakeoutDeleted> = (value, where) => {
  const field = fieldsOf(value, where);
  return { id: field("id", text), deletedAt: field("deletedAt", time) };
};

/** Throws Damaged at the first id that is empty or already in `seen`; `where` is the place of each. */
function eachOnce(ids: readonly string[], where: (i: number) => string, seen = new Set<string>()): Set<string> {
  ids.forEach((id, i) => {
    if (id === "" || seen.has(id)) throw new Damaged(where(i));
    seen.add(id);
  });
  return seen;
}

/**
 * What the fields can't show one by one: no id appears twice, and whatever a
 * record points at (the modifications one needs, a reading's modification, a
 * car's cover…) is in the document.
 */
function checkTogether(document: TakeoutDocument): void {
  const lists = toLists(document.cars);
  const idsOf = (records: readonly TakeoutRecord[]) => new Set(records.map((record) => record.id));
  const [mods, costs, recurringCosts, services] = [idsOf(lists.mods), idsOf(lists.costs), idsOf(lists.recurring), idsOf(lists.services)];
  const among = (ids: ReadonlySet<string>, id: string | undefined, where: string) => {
    if (id !== undefined && !ids.has(id)) throw new Damaged(where);
  };
  const seen = new Set<string>();
  document.cars.forEach((car, c) => {
    const at = "cars[" + c + "]";
    const once = (records: readonly TakeoutRecord[], list: string) =>
      eachOnce(
        records.map((record) => record.id),
        (i) => at + list + "[" + i + "].id",
        seen,
      );
    eachOnce([car.id], () => at + ".id", seen);
    once(car.modifications, ".modifications");
    once(car.costs, ".costs");
    once(car.recurringCosts, ".recurringCosts");
    once(car.readings, ".readings");
    once(car.services, ".services");
    once(car.photos, ".photos");
    among(idsOf(car.photos), car.coverPhoto, at + ".coverPhoto");
    car.modifications.forEach((mod, i) =>
      mod.needs.forEach((need, n) => among(mods, need, at + ".modifications[" + i + "].needs[" + n + "]")),
    );
    car.costs.forEach((cost, i) => among(recurringCosts, cost.recurringCost, at + ".costs[" + i + "].recurringCost"));
    car.readings.forEach((reading, i) => {
      among(mods, reading.modification, at + ".readings[" + i + "].modification");
      among(services, reading.service, at + ".readings[" + i + "].service");
      among(costs, reading.cost, at + ".readings[" + i + "].cost");
    });
    car.photos.forEach((photo, i) => among(mods, photo.modification, at + ".photos[" + i + "].modification"));
  });
  perList((kind) =>
    eachOnce(
      document.savedLists[kind].map(({ name }) => nameKey(name)),
      (i) => "savedLists." + kind + "[" + i + "].name",
    ),
  );
  eachOnce(
    document.settings.map(({ name }) => name),
    (i) => "settings[" + i + "].name",
  );
  eachOnce(
    document.deleted.map(({ id }) => id),
    (i) => "deleted[" + i + "].id",
  );
}

/**
 * Reads garage.json, checking everything the app will rely on, so that what
 * comes out can be stored as it is. Fields it doesn't know are ignored.
 */
export function parseTakeout(text: string): Result<TakeoutDocument, TakeoutProblem> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail({ kind: "damaged" });
  }
  if (typeof json !== "object" || json === null || !("app" in json) || json.app !== "Garage") return fail({ kind: "notGarage" });
  try {
    const field = fieldsOf(json, "");
    const format = field("format", number);
    if (format > TAKEOUT_FORMAT) return fail({ kind: "newerFormat" });
    if (format < 1) throw new Damaged("format");
    const document: TakeoutDocument = {
      app: "Garage",
      format,
      exportedAt: field("exportedAt", time),
      cars: field("cars", listOf(car)),
      savedLists: field("savedLists", savedLists),
      settings: field("settings", listOf(setting)),
      deleted: field("deleted", listOf(deletion)),
    };
    checkTogether(document);
    return ok(document);
  } catch (error) {
    if (error instanceof Damaged) return fail({ kind: "damaged", where: error.where });
    throw error;
  }
}
