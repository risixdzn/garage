import { describe, expect, it } from "vitest";
import {
  TAKEOUT_FORMAT,
  toLists,
  type InCar,
  type TakeoutCarFields,
  type TakeoutCost,
  type TakeoutDocument,
  type TakeoutLists,
  type TakeoutMod,
  type TakeoutPhoto,
  type TakeoutReading,
  type TakeoutRecurring,
  type TakeoutService,
} from "./takeout";
import {
  RECORD,
  changesBetween,
  consistent,
  countChanges,
  listChanges,
  mergeTakeouts,
  otherChanges,
  restoreTakeout,
  takeoutOf,
  tidied,
  withoutPhotos,
  type TakeoutParts,
} from "./takeout-merge";

// Times are hours of one day: at(9) is nine o'clock.
const at = (hour: number) => new Date(Date.UTC(2026, 10, 1, hour)).toISOString();
/** Made at 1 and, unless said, not changed since. */
const stamp = (id: string, changed = 1) => ({ id, createdAt: at(1), updatedAt: at(changed) });

const car = (id: string, changed?: number, more: Partial<TakeoutCarFields> = {}): TakeoutCarFields => ({
  ...stamp(id, changed),
  name: id,
  make: "",
  model: "",
  notes: "",
  ...more,
});
const mod = (id: string, changed?: number, more: Partial<InCar<TakeoutMod>> = {}): InCar<TakeoutMod> => ({
  ...stamp(id, changed),
  car: "car",
  name: id,
  brand: "",
  category: "",
  priority: "medium",
  status: "planned",
  dates: {},
  expenses: [],
  notes: "",
  links: [],
  needs: [],
  ...more,
});
const cost = (id: string, changed?: number, more: Partial<InCar<TakeoutCost>> = {}): InCar<TakeoutCost> => ({
  ...stamp(id, changed),
  car: "car",
  type: "fuel",
  amount: 1,
  date: "2026-11-01",
  note: "",
  ...more,
});
const recurring = (id: string, changed?: number): InCar<TakeoutRecurring> => ({
  ...stamp(id, changed),
  car: "car",
  type: "insurance",
  amount: 1,
  months: [1],
  start: "2026-01-10",
  note: "",
});
const reading = (id: string, changed?: number, more: Partial<InCar<TakeoutReading>> = {}): InCar<TakeoutReading> => ({
  ...stamp(id, changed),
  car: "car",
  date: "2026-11-01",
  km: 1,
  ...more,
});
const service = (id: string, changed?: number): InCar<TakeoutService> => ({
  ...stamp(id, changed),
  car: "car",
  date: "2026-11-01",
  notes: "",
});
const photo = (id: string, changed?: number, more: Partial<InCar<TakeoutPhoto>> = {}): InCar<TakeoutPhoto> => ({
  ...stamp(id, changed),
  car: "car",
  width: 1,
  height: 1,
  file: "photos/" + id + ".jpg",
  thumbnail: "thumbnails/" + id + ".jpg",
  ...more,
});
const gone = (id: string, hour: number) => ({ id, deletedAt: at(hour) });

const NO_LISTS: TakeoutLists = { cars: [], mods: [], costs: [], recurring: [], readings: [], services: [], photos: [] };
const NO_NAMES = { brand: [], category: [], expenseLabel: [], linkLabel: [], make: [] };
/** A garage with one car "car" unless it says otherwise. */
function garage(lists: Partial<TakeoutLists> = {}, more: Partial<Omit<TakeoutParts, "lists">> = {}): TakeoutDocument {
  return takeoutOf({
    exportedAt: at(0),
    lists: { ...NO_LISTS, cars: [car("car")], ...lists },
    savedLists: NO_NAMES,
    settings: [],
    deleted: [],
    ...more,
  });
}
const idOf = (item: { id: string }) => item.id;
const ids = (records: readonly { id: string }[]) => records.map(idOf).sort();
/** What is in a garage, kind by kind. */
const contents = (document: TakeoutDocument) => {
  const lists = toLists(document.cars);
  return {
    cars: ids(lists.cars),
    mods: ids(lists.mods),
    costs: ids(lists.costs),
    recurring: ids(lists.recurring),
    readings: ids(lists.readings),
    services: ids(lists.services),
    photos: ids(lists.photos),
    deleted: ids(document.deleted),
  };
};
const NOTHING = contents(garage({ cars: [] }));
const modsOf = (document: TakeoutDocument) => toLists(document.cars).mods;

describe("joining two takeouts", () => {
  it("has what either has", () => {
    const local = garage({ mods: [mod("mine")], services: [service("oil")] });
    const incoming = garage({ cars: [car("car"), car("theirs")], mods: [mod("new", 1, { car: "theirs" })], costs: [cost("fuel")] });
    expect(contents(mergeTakeouts(local, incoming))).toEqual({
      ...NOTHING,
      cars: ["car", "theirs"],
      mods: ["mine", "new"],
      costs: ["fuel"],
      services: ["oil"],
    });
    expect(mergeTakeouts(local, incoming).cars[1].modifications.map(RECORD.id)).toEqual(["new"]);
  });

  it("keeps, of a record both have, the whole copy that was changed last", () => {
    const older = mod("m", 2, { name: "Older", notes: "only the older copy has notes" });
    const newer = mod("m", 3, { name: "Newer" });
    expect(modsOf(mergeTakeouts(garage({ mods: [older] }), garage({ mods: [newer] })))).toEqual([newer]);
    expect(modsOf(mergeTakeouts(garage({ mods: [newer] }), garage({ mods: [older] })))).toEqual([newer]);
  });

  it("keeps the same copy on both devices when both were changed at the same moment: the one that says more", () => {
    const one = mod("m", 2, { name: "One" });
    const other = mod("m", 2, { name: "Other" });
    expect(modsOf(mergeTakeouts(garage({ mods: [one] }), garage({ mods: [other] })))).toEqual([other]);
    expect(modsOf(mergeTakeouts(garage({ mods: [other] }), garage({ mods: [one] })))).toEqual([other]);
    // a car that lost its cover on a device the photo never reached gets it back, instead of taking it away from the other
    const whole = garage({ cars: [car("car", 2, { coverPhoto: "p" })], photos: [photo("p")] });
    const without = garage({ cars: [car("car", 2)], photos: [photo("p")] });
    expect(mergeTakeouts(without, whole)).toEqual(whole);
    expect(mergeTakeouts(whole, without)).toEqual(whole);
    // names and settings too
    const named = (name: string) => garage({}, { savedLists: { ...NO_NAMES, brand: [{ name, usedAt: at(2) }] } });
    expect(mergeTakeouts(named("koni"), named("Koni"))).toEqual(mergeTakeouts(named("Koni"), named("koni")));
    const chosen = (value: string) => garage({}, { settings: [{ name: "currency", value, updatedAt: at(0) }] });
    expect(mergeTakeouts(chosen("EUR"), chosen("BRL"))).toEqual(mergeTakeouts(chosen("BRL"), chosen("EUR")));
  });

  it("keeps one payment where both devices settled the same one, and one reading where both logged it with the same thing", () => {
    const shared = { recurring: [recurring("r")], mods: [mod("m")], services: [service("s")] };
    const due = { recurringCost: "r", due: "2026-07-10" };
    const a = garage({
      ...shared,
      costs: [cost("paid-a", 3, due), cost("fuel-a", 2), cost("next", 2, { ...due, due: "2026-10-10" })],
      readings: [reading("install-a", 5, { modification: "m" }), reading("service-a", 2, { service: "s" }), reading("by-hand-a", 2)],
    });
    const b = garage({
      ...shared,
      costs: [cost("paid-b", 4, due), cost("fuel-b", 2)],
      readings: [reading("install-b", 4, { modification: "m" }), reading("service-b", 2, { service: "s" }), reading("by-hand-b", 2)],
    });
    const merged = mergeTakeouts(a, b);
    expect(mergeTakeouts(b, a)).toEqual(merged);
    expect(contents(merged)).toEqual({
      ...NOTHING,
      cars: ["car"],
      mods: ["m"],
      recurring: ["r"],
      services: ["s"],
      costs: ["fuel-a", "fuel-b", "next", "paid-b"], // settled last
      // logged last; the two of the service were logged at the same moment, and both devices keep the same one
      readings: ["by-hand-a", "by-hand-b", "install-a", "service-b"],
      deleted: ["install-b", "paid-a", "service-a"],
    });
    // the copy left out is deleted as of the change that beat it: it does not come back from a device that still has it…
    expect(merged.deleted).toEqual([gone("install-b", 5), gone("paid-a", 4), gone("service-a", 2)]);
    expect(mergeTakeouts(merged, a)).toEqual(merged);
    expect(mergeTakeouts(a, merged)).toEqual(merged);
    // …unless it is settled again there, later: then it is the one that stays
    const again = garage({ ...shared, costs: [cost("paid-a", 6, due)] });
    const after = mergeTakeouts(merged, again);
    expect(contents(after).costs).toEqual(["fuel-a", "fuel-b", "next", "paid-a"]);
    expect(after.deleted).toEqual([gone("install-b", 5), gone("paid-b", 6), gone("service-a", 2)]);
  });

  it("lets the reading of a payment that is left out go with it", () => {
    const due = { recurringCost: "r", due: "2026-07-10", km: 1 };
    const a = garage({ recurring: [recurring("r")], costs: [cost("a", 2, due)], readings: [reading("of-a", 2, { cost: "a" })] });
    const b = garage({ recurring: [recurring("r")], costs: [cost("b", 3, due)], readings: [reading("of-b", 3, { cost: "b" })] });
    expect(contents(mergeTakeouts(a, b))).toMatchObject({ costs: ["b"], readings: ["of-b"], deleted: ["a"] });
  });

  it("takes a record to the car its newer copy is in", () => {
    const cars = [car("car"), car("other")];
    const merged = mergeTakeouts(garage({ cars, costs: [cost("c", 2)] }), garage({ cars, costs: [cost("c", 3, { car: "other" })] }));
    expect(merged.cars.map((each) => each.costs.length)).toEqual([0, 1]);
  });

  it("deletes here what was deleted there, and does not bring back what was deleted here", () => {
    const both = { mods: [mod("kept"), mod("m", 2)] };
    const deletedThere = mergeTakeouts(garage(both), garage({ mods: [mod("kept")] }, { deleted: [gone("m", 3)] }));
    const deletedHere = mergeTakeouts(garage({ mods: [mod("kept")] }, { deleted: [gone("m", 3)] }), garage(both));
    expect(contents(deletedThere)).toEqual({ ...NOTHING, cars: ["car"], mods: ["kept"], deleted: ["m"] });
    expect(deletedHere).toEqual(deletedThere);
  });

  it("keeps a record that was changed after it was deleted, and forgets the deletion", () => {
    const changedHere = mergeTakeouts(garage({ mods: [mod("m", 4)] }), garage({}, { deleted: [gone("m", 3)] }));
    const changedThere = mergeTakeouts(garage({}, { deleted: [gone("m", 3)] }), garage({ mods: [mod("m", 4)] }));
    expect(contents(changedHere)).toEqual({ ...NOTHING, cars: ["car"], mods: ["m"] });
    expect(changedThere).toEqual(changedHere);
    // deleted at the very moment it was changed: deleted
    expect(contents(mergeTakeouts(garage({ mods: [mod("m", 3)] }), garage({}, { deleted: [gone("m", 3)] }))).mods).toEqual([]);
  });

  it("remembers every deletion either knows of, by its latest time", () => {
    const merged = mergeTakeouts(
      garage({}, { deleted: [gone("a", 2), gone("b", 5)] }),
      garage({}, { deleted: [gone("b", 3), gone("c", 4)] }),
    );
    expect(merged.deleted).toEqual([gone("a", 2), gone("b", 5), gone("c", 4)]);
  });

  it("lets a deleted car take everything of it along, also what the other device added or changed since", () => {
    const local = garage({
      cars: [car("car"), car("kept")],
      mods: [mod("old"), mod("changed-since", 9), mod("safe", 1, { car: "kept" })],
      costs: [cost("added-since", 9)],
      recurring: [recurring("r")],
      readings: [reading("km")],
      services: [service("s")],
      photos: [photo("p")],
    });
    const incoming = garage({ cars: [car("kept")] }, { deleted: [gone("car", 5), gone("old", 5), gone("changed-since", 5), gone("r", 5)] });
    const expected = { ...NOTHING, cars: ["kept"], mods: ["safe"], deleted: ["car", "changed-since", "old", "r"] };
    expect(contents(mergeTakeouts(local, incoming))).toEqual(expected);
    expect(contents(mergeTakeouts(incoming, local))).toEqual(expected);
  });

  it("lets a deleted record take along what was logged with it, as the app does", () => {
    const local = garage({
      mods: [mod("m"), mod("other")],
      recurring: [recurring("r")],
      services: [service("s")],
      costs: [cost("payment", 9, { recurringCost: "r" }), cost("fuel"), cost("wash")],
      photos: [photo("of-m", 9, { modification: "m" }), photo("of-car"), photo("of-other", 1, { modification: "other" })],
      readings: [
        reading("at-install", 9, { modification: "m" }),
        reading("at-service", 9, { service: "s" }),
        reading("at-fill-up", 9, { cost: "fuel" }),
        reading("by-hand"),
      ],
    });
    const incoming = garage(
      { mods: [mod("other")], costs: [cost("wash")] },
      { deleted: [gone("m", 5), gone("r", 5), gone("s", 5), gone("fuel", 5)] },
    );
    expect(contents(mergeTakeouts(local, incoming))).toEqual({
      ...NOTHING,
      cars: ["car"],
      mods: ["other"],
      costs: ["wash"],
      photos: ["of-car", "of-other"],
      readings: ["by-hand"],
      deleted: ["fuel", "m", "r", "s"],
    });
  });

  it("makes a modification stop needing one that is gone, and a car lose a cover that is gone, without calling them changed", () => {
    const local = garage({
      cars: [car("car", 9, { coverPhoto: "cover" })],
      mods: [mod("m"), mod("kept"), mod("needing", 9, { needs: ["kept", "m"] })],
      photos: [photo("cover")],
    });
    const merged = mergeTakeouts(local, garage({ mods: [mod("kept")] }, { deleted: [gone("m", 5), gone("cover", 5)] }));
    expect(merged.cars[0]).toMatchObject({ coverPhoto: undefined, updatedAt: at(9) });
    expect(merged.cars[0].modifications).toEqual([
      expect.objectContaining({ id: "kept" }),
      expect.objectContaining({ id: "needing", needs: ["kept"], updatedAt: at(9) }),
    ]);
  });

  it("joins the saved names by list and spelling: the one used last stays, and a forgotten one stays forgotten unless used since", () => {
    const used = (name: string, hour: number) => ({ name, usedAt: at(hour) });
    const local = garage(
      {},
      {
        savedLists: { ...NO_NAMES, brand: [used("Bilstein", 2), used("Koni", 2), used("Eibach", 6)], make: [used("Honda", 2)] },
        deleted: [gone("term:brand:eibach", 5), gone("term:make:mazda", 5)],
      },
    );
    const incoming = garage(
      {},
      {
        savedLists: {
          ...NO_NAMES,
          brand: [used("BILSTEIN", 3), used("koni", 1), used("KW", 1)],
          make: [used("Mazda", 4), used("Bilstein", 1)],
        },
        deleted: [gone("term:brand:kw", 2), gone("term:make:honda", 3)],
      },
    );
    const merged = mergeTakeouts(local, incoming);
    expect(merged.savedLists).toEqual({
      ...NO_NAMES,
      brand: [used("Eibach", 6), used("BILSTEIN", 3), used("Koni", 2)],
      make: [used("Bilstein", 1)],
    });
    expect(ids(merged.deleted)).toEqual(["term:brand:kw", "term:make:honda", "term:make:mazda"]);
  });

  it("joins the settings the same way: the one chosen last, and none where it was put back to automatic since", () => {
    const chosen = (name: string, value: string, hour: number) => ({ name, value, updatedAt: at(hour) });
    const local = garage(
      {},
      { settings: [chosen("currency", "EUR", 2), chosen("language", "pt-BR", 4), chosen("monthlyBudget", "500", 2)] },
    );
    const incoming = garage(
      {},
      {
        settings: [chosen("currency", "BRL", 3), chosen("language", "en-US", 3), chosen("distanceUnit", "mi", 1)],
        deleted: [gone("setting:monthlyBudget", 3)],
      },
    );
    const merged = mergeTakeouts(local, incoming);
    expect(merged.settings).toEqual([chosen("currency", "BRL", 3), chosen("distanceUnit", "mi", 1), chosen("language", "pt-BR", 4)]);
    expect(merged.deleted).toEqual([gone("setting:monthlyBudget", 3)]);
  });

  it("comes to the same garage from either side, and joining again changes nothing", () => {
    const a = garage(
      {
        cars: [car("car", 4, { notes: "a", coverPhoto: "p1" }), car("a-only")],
        mods: [mod("m1", 2), mod("m2", 6, { needs: ["m1"] }), mod("m4", 1, { car: "a-only" })],
        costs: [cost("c1", 2), cost("c3", 3)],
        photos: [photo("p1")],
        readings: [reading("r1", 1, { cost: "c1" })],
      },
      { deleted: [gone("m3", 5), gone("s1", 2)] },
    );
    const b = garage(
      {
        cars: [car("car", 5, { notes: "b", coverPhoto: "p1" })],
        mods: [mod("m1", 3, { name: "renamed" }), mod("m2", 2), mod("m3", 4)],
        costs: [cost("c2", 2)],
        photos: [photo("p1"), photo("p2")],
        services: [service("s1", 7)],
      },
      { deleted: [gone("c1", 4), gone("a-only", 3)] },
    );
    const here = mergeTakeouts(a, b);
    expect(mergeTakeouts(b, a)).toEqual(here);
    expect(contents(here)).toEqual({
      ...NOTHING,
      cars: ["car"],
      mods: ["m1", "m2"],
      costs: ["c2", "c3"],
      photos: ["p1", "p2"],
      services: ["s1"],
      deleted: ["a-only", "c1", "m3"],
    });
    expect(here.cars[0].notes).toBe("b");
    expect(here.cars[0].modifications.map((each) => each.name)).toEqual(["renamed", "m2"]);
    for (const other of [a, b, here]) expect(mergeTakeouts(here, other)).toEqual(here);
    expect(mergeTakeouts(a, a)).toEqual(a);
  });
});

describe("a garage without some of its records", () => {
  it("drops what pointed at them, and what pointed at those", () => {
    const { lists: tidy, extra } = consistent({
      ...NO_LISTS,
      cars: [car("car", 1, { coverPhoto: "p" })],
      mods: [mod("m"), mod("stray", 1, { car: "nowhere" }), mod("needing", 1, { needs: ["stray", "m"] })],
      recurring: [recurring("r")],
      costs: [cost("payment", 1, { recurringCost: "gone" }), cost("fuel", 1, { recurringCost: "r" })],
      // the stray modification is of no car: its photo goes with it, and the car's cover with the photo
      photos: [photo("p", 1, { modification: "stray" })],
      readings: [reading("of-payment", 1, { cost: "payment" }), reading("of-fuel", 1, { cost: "fuel" })],
    });
    expect(ids(tidy.mods)).toEqual(["m", "needing"]);
    expect(tidy.mods[1].needs).toEqual(["m"]);
    expect(tidy.photos).toEqual([]);
    expect(tidy.cars[0].coverPhoto).toBeUndefined();
    expect(ids(tidy.costs)).toEqual(["fuel"]);
    expect(ids(tidy.readings)).toEqual(["of-fuel"]);
    expect(extra).toEqual([]);
  });

  it("keeps each saved name once: of two spellings, the one used last", () => {
    const used = (name: string, hour: number) => ({ name, usedAt: at(hour) });
    const document = garage({}, { savedLists: { ...NO_NAMES, brand: [used("Koni", 2), used("Bilstein", 3)], make: [used("Koni", 1)] } });
    const twice = {
      ...document,
      savedLists: { ...document.savedLists, brand: [used("KONI", 4), ...document.savedLists.brand, used("koni", 1)] },
    };
    expect(tidied(twice).savedLists).toEqual({ ...NO_NAMES, brand: [used("KONI", 4), used("Bilstein", 3)], make: [used("Koni", 1)] });
    expect(tidied(document)).toEqual(document);
  });

  it("drops a cover that is a photo of another car", () => {
    const document = garage({ cars: [car("car", 1, { coverPhoto: "p" }), car("other", 1, { coverPhoto: "p" })], photos: [photo("p")] });
    expect(tidied(document).cars.map((each) => each.coverPhoto)).toEqual(["p", undefined]);
    expect(tidied(tidied(document))).toEqual(tidied(document));
  });

  it("leaves out photos whose pictures are missing, and the covers they were", () => {
    const document = garage({
      cars: [car("car", 1, { coverPhoto: "p1" })],
      mods: [mod("m")],
      photos: [photo("p1"), photo("p2", 1, { modification: "m" })],
    });
    const without = withoutPhotos(document, new Set(["p1"]));
    expect(without.cars[0].coverPhoto).toBeUndefined();
    expect(ids(without.cars[0].photos)).toEqual(["p2"]);
    expect(without.deleted).toEqual([]);
    expect(withoutPhotos(document, new Set())).toEqual(document);
  });
});

describe("replacing a garage with a takeout", () => {
  it("gives what the takeout says, and counts what this device had deleted as changed now, so that it is back for good", () => {
    const used = (name: string, hour: number) => ({ name, usedAt: at(hour) });
    const chosen = (value: string, hour: number) => ({ name: "currency", value, updatedAt: at(hour) });
    const backup = garage(
      { mods: [mod("kept", 2), mod("restored", 2)], photos: [photo("of-restored", 2, { modification: "restored" })] },
      {
        savedLists: { ...NO_NAMES, brand: [used("Koni", 2), used("Bilstein", 1)] },
        settings: [chosen("BRL", 2)],
        deleted: [gone("old", 1)],
      },
    );
    const local = garage(
      { mods: [mod("kept", 5, { name: "changed since" }), mod("added-since")] },
      {
        savedLists: { ...NO_NAMES, brand: [used("Koni", 3)] },
        deleted: [
          gone("restored", 4),
          gone("of-restored", 4),
          gone("term:brand:bilstein", 4),
          gone("setting:currency", 4),
          gone("else", 4),
        ],
      },
    );
    const restored = restoreTakeout(local, backup, at(9));
    expect(restored).toEqual(
      garage(
        { mods: [mod("kept", 2), mod("restored", 9)], photos: [photo("of-restored", 9, { modification: "restored" })] },
        {
          savedLists: { ...NO_NAMES, brand: [used("Bilstein", 9), used("Koni", 2)] },
          settings: [chosen("BRL", 9)],
          deleted: [gone("old", 1)],
        },
      ),
    );
    // a device that had heard of the deletion gets the modification back instead of deleting it again
    const other = garage({ mods: [mod("kept", 2)] }, { deleted: [gone("restored", 4), gone("of-restored", 4)] });
    expect(contents(mergeTakeouts(other, restored))).toMatchObject({
      mods: ["kept", "restored"],
      photos: ["of-restored"],
      deleted: ["old"],
    });
    // with nothing deleted here, it is the takeout as it is
    expect(restoreTakeout(garage(), backup, at(9))).toEqual(backup);
  });
});

describe("what differs between two garages", () => {
  it("is what to add, update and remove", () => {
    const from = [mod("same"), mod("changed"), mod("removed")];
    const to = [mod("changed", 1, { notes: "new" }), mod("added"), mod("same")];
    const changes = changesBetween(from, to, RECORD.id);
    expect({ added: ids(changes.added), updated: ids(changes.updated), removed: ids(changes.removed) }).toEqual({
      added: ["added"],
      updated: ["changed"],
      removed: ["removed"],
    });
    expect(changes.updated[0].notes).toBe("new");
  });

  it("does not mind the order fields are written in, or an empty field written as nothing", () => {
    const one = { id: "m", name: "x", dates: { planned: "2026-11-01", bought: undefined }, links: [{ url: "u", label: "l" }] };
    const other = { links: [{ label: "l", url: "u" }], dates: { planned: "2026-11-01" }, estimate: undefined, name: "x", id: "m" };
    expect(changesBetween<object>([one], [other], () => "m").updated).toEqual([]);
    expect(changesBetween<object>([one], [{ ...other, links: [] }], () => "m").updated.length).toBe(1);
  });

  it("counts the settings and the saved names that are added, changed or taken away", () => {
    const used = (name: string, hour: number) => ({ name, usedAt: at(hour) });
    const chosen = (name: string, value: string) => ({ name, value, updatedAt: at(1) });
    const from = garage(
      {},
      {
        savedLists: { ...NO_NAMES, brand: [used("Koni", 1), used("Bilstein", 1)], make: [used("Honda", 1)] },
        settings: [chosen("currency", "BRL"), chosen("monthlyBudget", "500")],
      },
    );
    const to = garage(
      {},
      {
        savedLists: { ...NO_NAMES, brand: [used("KONI", 2), used("Bilstein", 1)], category: [used("Brakes", 1)] },
        settings: [chosen("currency", "EUR"), chosen("monthlyBudget", "500")],
      },
    );
    expect(otherChanges(from, to)).toEqual({ settings: 1, savedNames: 3 });
    expect(otherChanges(from, from)).toEqual({ settings: 0, savedNames: 0 });
  });

  it("counts by kind, and does not count a photo as changed for being filed elsewhere", () => {
    const from = toLists(garage({ mods: [mod("m")], photos: [photo("p"), photo("q")], costs: [cost("c")] }).cars);
    const to = toLists(
      garage({
        cars: [car("car", 2)],
        mods: [mod("m"), mod("n")],
        photos: [photo("p", 1, { file: "photos/renamed.jpg", thumbnail: "thumbnails/renamed.jpg" }), photo("q", 1, { modification: "m" })],
      }).cars,
    );
    const none = { added: 0, updated: 0, removed: 0 };
    expect(countChanges(listChanges(from, to))).toEqual({
      cars: { ...none, updated: 1 },
      mods: { ...none, added: 1 },
      costs: { ...none, removed: 1 },
      recurring: none,
      readings: none,
      services: none,
      photos: { ...none, updated: 1 },
    });
    expect(countChanges(listChanges(from, from)).photos).toEqual(none);
  });
});

describe("the document of a garage", () => {
  it("is in an order of its own: cars and records by age, names by last use, settings and deletions by what they are", () => {
    const document = takeoutOf({
      exportedAt: at(0),
      lists: { ...NO_LISTS, cars: [{ ...car("b"), createdAt: at(3) }, car("z"), car("a")] },
      savedLists: {
        ...NO_NAMES,
        make: [
          { name: "Mazda", usedAt: at(1) },
          { name: "Honda", usedAt: at(2) },
          { name: "BMW", usedAt: at(1) },
        ],
      },
      settings: [
        { name: "language", value: "pt-BR", updatedAt: at(1) },
        { name: "currency", value: "BRL", updatedAt: at(2) },
      ],
      deleted: [gone("y", 1), gone("x", 2)],
    });
    expect(document).toMatchObject({ app: "Garage", format: TAKEOUT_FORMAT, exportedAt: at(0) });
    expect(document.cars.map(RECORD.id)).toEqual(["a", "z", "b"]);
    expect(document.savedLists.make.map((saved) => saved.name)).toEqual(["Honda", "BMW", "Mazda"]);
    expect(document.settings.map((setting) => setting.name)).toEqual(["currency", "language"]);
    expect(document.deleted.map(idOf)).toEqual(["x", "y"]);
  });
});
