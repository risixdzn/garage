import { describe, expect, it } from "vitest";
import {
  TAKEOUT_FORMAT,
  fromLists,
  isGarageSetting,
  parseTakeout,
  placePhotos,
  settingUid,
  termUid,
  toLists,
  withCurrency,
  writeTakeout,
  type TakeoutCar,
  type TakeoutDocument,
  type UnplacedPhoto,
} from "./takeout";

const times = { createdAt: "2026-11-01T12:00:00.000Z", updatedAt: "2026-11-02T08:30:00.000Z" };
const civic: TakeoutCar = {
  id: "car-1",
  name: "Daily",
  make: "Honda",
  model: "Civic",
  year: 1999,
  engine: "B16",
  purchaseDate: "2020-05-01",
  purchasePrice: 5000,
  notes: "",
  coverPhoto: "photo-1",
  serviceInterval: { everyKm: 5000 },
  ...times,
  modifications: [
    {
      id: "mod-1",
      name: "Coilovers",
      brand: "BC Racing",
      category: "Suspensão",
      priority: "high",
      status: "installed",
      dates: { planned: "2026-10-01", installed: "2026-10-20" },
      expenses: [{ label: "Part", amount: 900.5 }],
      estimate: 1000,
      notes: 'Says "soft"\non the box',
      links: [{ url: "https://shop.example.com/c", label: "Shop" }],
      needs: [],
      ...times,
    },
    {
      id: "mod-2",
      name: "Wheels",
      brand: "",
      category: "",
      priority: "low",
      status: "planned",
      dates: { planned: "2026-11-01" },
      expenses: [],
      notes: "",
      links: [],
      needs: ["mod-1"],
      ...times,
    },
  ],
  costs: [
    { id: "cost-1", type: "fuel", amount: 250, date: "2026-10-25", note: "Shell", liters: 40, km: 51400, ...times },
    {
      id: "cost-2",
      type: "insurance",
      amount: 0,
      date: "2026-10-10",
      note: "",
      recurringCost: "recurring-1",
      due: "2026-10-10",
      skipped: true,
      ...times,
    },
  ],
  recurringCosts: [
    {
      id: "recurring-1",
      type: "insurance",
      amount: 500,
      months: [1, 4, 7, 10],
      start: "2026-01-10",
      end: "2027-01-10",
      since: "2026-03-01",
      note: "Porto",
      ...times,
    },
  ],
  readings: [
    { id: "reading-1", date: "2026-10-20", km: 51000, modification: "mod-1", ...times },
    { id: "reading-2", date: "2026-10-25", km: 51400, cost: "cost-1", ...times },
    { id: "reading-3", date: "2026-09-01", km: 50000, service: "service-1", ...times },
    { id: "reading-4", date: "2026-10-30", km: 51800, ...times },
  ],
  services: [{ id: "service-1", date: "2026-09-01", km: 50000, notes: "Oil", ...times }],
  photos: [
    {
      id: "photo-1",
      modification: "mod-1",
      width: 1600,
      height: 1200,
      ...times,
      file: "photos/daily/coilovers.jpg",
      thumbnail: "thumbnails/daily/coilovers.jpg",
    },
    {
      id: "photo-2",
      width: 1200,
      height: 1600,
      ...times,
      file: "photos/daily/2026-11-01.jpg",
      thumbnail: "thumbnails/daily/2026-11-01.jpg",
    },
  ],
};
const miata: TakeoutCar = {
  id: "car-2",
  name: "",
  make: "Mazda",
  model: "MX-5",
  notes: "Weekends",
  ...times,
  modifications: [],
  costs: [],
  recurringCosts: [],
  readings: [],
  services: [],
  photos: [],
};
const garage: TakeoutDocument = {
  app: "Garage",
  format: TAKEOUT_FORMAT,
  exportedAt: "2026-11-28T22:00:00.000Z",
  cars: [civic, miata],
  savedLists: {
    brand: [{ name: "BC Racing", usedAt: times.updatedAt }],
    category: [{ name: "Suspensão", usedAt: times.updatedAt }],
    expenseLabel: [{ name: "Part", usedAt: times.updatedAt }],
    linkLabel: [],
    make: [
      { name: "Mazda", usedAt: times.updatedAt },
      { name: "Honda", usedAt: times.createdAt },
    ],
  },
  settings: [
    { name: "currency", value: "BRL", updatedAt: times.updatedAt },
    { name: "monthlyBudget", value: "750", updatedAt: times.updatedAt },
  ],
  deleted: [{ id: "mod-0", deletedAt: "2026-11-03T09:00:00.000Z" }],
};

/** The problem with garage.json after `change` was made to it by hand. */
function afterChanging(change: (json: ReturnType<typeof JSON.parse>) => void) {
  const json = JSON.parse(writeTakeout(garage));
  change(json);
  const read = parseTakeout(JSON.stringify(json));
  return read.ok ? "fine" : read.error;
}
const damagedAt = (where: string) => ({ kind: "damaged", where });

describe("garage.json", () => {
  it("is written so that a person can read it, and read back as it was", () => {
    const text = writeTakeout(garage);
    expect(
      text.startsWith(
        '{\n  "app": "Garage",\n  "format": 1,\n  "exportedAt": "2026-11-28T22:00:00.000Z",\n  "cars": [\n    {\n      "id": "car-1",\n      "name": "Daily",',
      ),
    ).toBe(true);
    expect(text).toContain('"needs": [\n            "mod-1"\n          ]');
    const read = parseTakeout(text);
    expect(read).toEqual({ ok: true, value: garage });
    // and written again it is the same text, field for field
    expect(read.ok && writeTakeout(read.value)).toBe(text);
  });

  it("is read without the fields this version doesn't know, and with nothing where a field is left empty", () => {
    expect(
      afterChanging((json) => {
        json.madeOn = "iPhone";
        json.cars[0].nickname = "Dai";
        json.cars[0].year = null;
        json.cars[0].modifications[0].torque = 5;
      }),
    ).toBe("fine");
    const read = parseTakeout(JSON.stringify({ ...garage, cars: [{ ...miata, nickname: "Mia", year: null }] }));
    expect(read).toEqual({ ok: true, value: { ...garage, cars: [miata] } });
    expect(read.ok && "nickname" in read.value.cars[0]).toBe(false);
  });

  it("says so when the file is not a takeout of this app", () => {
    for (const text of ["[]", "{}", "42", "null", '"Garage"', '{"app":"Notes","format":1}', '{"cars":[]}']) {
      expect(parseTakeout(text)).toEqual({ ok: false, error: { kind: "notGarage" } });
    }
  });

  it("says so when a newer version of the app made it, whatever else is in it", () => {
    expect(parseTakeout('{"app":"Garage","format":2,"garages":{}}')).toEqual({ ok: false, error: { kind: "newerFormat" } });
    expect(afterChanging((json) => (json.format = TAKEOUT_FORMAT + 1))).toEqual({ kind: "newerFormat" });
  });

  it("says so when it is not text it can read, or was cut short", () => {
    const text = writeTakeout(garage);
    for (const cut of ["", "not json at all", "PK\u0003\u0004", text.slice(0, text.length / 2), text.slice(0, -3)]) {
      expect(parseTakeout(cut)).toEqual({ ok: false, error: { kind: "damaged" } });
    }
  });

  it("says where, when something in it is missing or is not what it should be", () => {
    expect(afterChanging((json) => delete json.format)).toEqual(damagedAt("format"));
    expect(afterChanging((json) => (json.exportedAt = "yesterday"))).toEqual(damagedAt("exportedAt"));
    expect(afterChanging((json) => delete json.cars)).toEqual(damagedAt("cars"));
    expect(afterChanging((json) => (json.cars = { first: json.cars[0] }))).toEqual(damagedAt("cars"));
    expect(afterChanging((json) => (json.cars[1] = "MX-5"))).toEqual(damagedAt("cars[1]"));
    expect(afterChanging((json) => (json.cars[0].name = 7))).toEqual(damagedAt("cars[0].name"));
    expect(afterChanging((json) => delete json.cars[0].id)).toEqual(damagedAt("cars[0].id"));
    expect(afterChanging((json) => (json.cars[0].year = "1999"))).toEqual(damagedAt("cars[0].year"));
    expect(afterChanging((json) => (json.cars[0].purchaseDate = "01/05/2020"))).toEqual(damagedAt("cars[0].purchaseDate"));
    expect(afterChanging((json) => (json.cars[0].serviceInterval.everyKm = "often"))).toEqual(damagedAt("cars[0].serviceInterval.everyKm"));
    expect(afterChanging((json) => (json.cars[0].createdAt = 1793620800000))).toEqual(damagedAt("cars[0].createdAt"));
    expect(afterChanging((json) => delete json.cars[1].photos)).toEqual(damagedAt("cars[1].photos"));
    expect(afterChanging((json) => (json.cars[0].modifications[1].status = "sold"))).toEqual(damagedAt("cars[0].modifications[1].status"));
    expect(afterChanging((json) => (json.cars[0].modifications[0].priority = "urgent"))).toEqual(
      damagedAt("cars[0].modifications[0].priority"),
    );
    expect(afterChanging((json) => (json.cars[0].modifications[0].dates.installed = "2026-02-31x"))).toEqual(
      damagedAt("cars[0].modifications[0].dates.installed"),
    );
    expect(afterChanging((json) => (json.cars[0].modifications[0].expenses[0].amount = "900,50"))).toEqual(
      damagedAt("cars[0].modifications[0].expenses[0].amount"),
    );
    expect(afterChanging((json) => delete json.cars[0].modifications[0].links[0].url)).toEqual(
      damagedAt("cars[0].modifications[0].links[0].url"),
    );
    expect(afterChanging((json) => (json.cars[0].modifications[1].needs = "mod-1"))).toEqual(damagedAt("cars[0].modifications[1].needs"));
    expect(afterChanging((json) => (json.cars[0].costs[0].type = "bribe"))).toEqual(damagedAt("cars[0].costs[0].type"));
    expect(afterChanging((json) => (json.cars[0].costs[0].amount = null))).toEqual(damagedAt("cars[0].costs[0].amount"));
    expect(afterChanging((json) => (json.cars[0].costs[1].skipped = "yes"))).toEqual(damagedAt("cars[0].costs[1].skipped"));
    expect(afterChanging((json) => (json.cars[0].recurringCosts[0].months = [0, 13]))).toEqual(
      damagedAt("cars[0].recurringCosts[0].months[0]"),
    );
    expect(afterChanging((json) => (json.cars[0].recurringCosts[0].start = "soon"))).toEqual(damagedAt("cars[0].recurringCosts[0].start"));
    expect(afterChanging((json) => (json.cars[0].readings[3].km = "51800"))).toEqual(damagedAt("cars[0].readings[3].km"));
    expect(afterChanging((json) => (json.cars[0].services[0].date = "2026-9-1"))).toEqual(damagedAt("cars[0].services[0].date"));
    expect(afterChanging((json) => delete json.cars[0].photos[1].file)).toEqual(damagedAt("cars[0].photos[1].file"));
    expect(afterChanging((json) => delete json.savedLists.make)).toEqual(damagedAt("savedLists.make"));
    expect(afterChanging((json) => (json.savedLists.brand[0].usedAt = ""))).toEqual(damagedAt("savedLists.brand[0].usedAt"));
    expect(afterChanging((json) => (json.settings[0].value = 5))).toEqual(damagedAt("settings[0].value"));
    expect(afterChanging((json) => delete json.deleted[0].deletedAt)).toEqual(damagedAt("deleted[0].deletedAt"));
  });

  it("takes a day only when it is on the calendar, and a time only as the app writes it, so that they mean the same on every device", () => {
    expect(afterChanging((json) => (json.cars[0].purchaseDate = "2020-02-31"))).toEqual(damagedAt("cars[0].purchaseDate"));
    expect(afterChanging((json) => (json.cars[0].purchaseDate = "2021-02-29"))).toEqual(damagedAt("cars[0].purchaseDate"));
    expect(afterChanging((json) => (json.cars[0].purchaseDate = "2020-13-01"))).toEqual(damagedAt("cars[0].purchaseDate"));
    expect(afterChanging((json) => (json.cars[0].purchaseDate = "2020-02-29"))).toBe("fine"); // a leap year
    for (const written of [
      "Nov 1 2026",
      "1",
      "2026-11-01",
      "2026-11-01T12:00:00",
      "2026-11-01T09:00:00.000-03:00",
      "2026-02-31T12:00:00.000Z",
    ]) {
      expect(afterChanging((json) => (json.cars[0].updatedAt = written))).toEqual(damagedAt("cars[0].updatedAt"));
    }
  });

  it("says where, when a record points at something that is not in the file", () => {
    expect(afterChanging((json) => (json.cars[0].modifications[1].needs = ["mod-1", "mod-9"]))).toEqual(
      damagedAt("cars[0].modifications[1].needs[1]"),
    );
    expect(afterChanging((json) => (json.cars[0].coverPhoto = "photo-9"))).toEqual(damagedAt("cars[0].coverPhoto"));
    expect(afterChanging((json) => (json.cars[1].coverPhoto = "photo-1"))).toEqual(damagedAt("cars[1].coverPhoto")); // another car's photo
    expect(afterChanging((json) => (json.cars[0].costs[1].recurringCost = "cost-1"))).toEqual(damagedAt("cars[0].costs[1].recurringCost"));
    expect(afterChanging((json) => (json.cars[0].readings[0].modification = "service-1"))).toEqual(
      damagedAt("cars[0].readings[0].modification"),
    );
    expect(afterChanging((json) => (json.cars[0].readings[1].cost = "gone"))).toEqual(damagedAt("cars[0].readings[1].cost"));
    expect(afterChanging((json) => (json.cars[0].readings[2].service = "gone"))).toEqual(damagedAt("cars[0].readings[2].service"));
    expect(afterChanging((json) => (json.cars[0].photos[0].modification = "mod-0"))).toEqual(damagedAt("cars[0].photos[0].modification"));
    expect(afterChanging((json) => json.cars[0].modifications.shift())).toEqual(damagedAt("cars[0].modifications[0].needs[0]"));
  });

  it("says where, when the same thing is in the file twice", () => {
    expect(afterChanging((json) => (json.cars[1].id = "car-1"))).toEqual(damagedAt("cars[1].id"));
    expect(afterChanging((json) => json.cars[1].modifications.push(json.cars[0].modifications[0]))).toEqual(
      damagedAt("cars[1].modifications[0].id"),
    );
    expect(afterChanging((json) => (json.cars[0].services[0].id = "cost-1"))).toEqual(damagedAt("cars[0].services[0].id")); // ids are one pool
    expect(afterChanging((json) => (json.cars[0].readings[1].id = ""))).toEqual(damagedAt("cars[0].readings[1].id"));
    expect(afterChanging((json) => json.savedLists.make.push({ name: " MAZDA", usedAt: times.createdAt }))).toEqual(
      damagedAt("savedLists.make[2].name"),
    );
    expect(afterChanging((json) => json.settings.push(json.settings[0]))).toEqual(damagedAt("settings[2].name"));
    expect(afterChanging((json) => json.deleted.push(json.deleted[0]))).toEqual(damagedAt("deleted[1].id"));
    // the same name on two lists is two names, and something deleted may be back
    expect(
      afterChanging((json) => {
        json.savedLists.brand.push({ name: "Honda", usedAt: times.createdAt });
        json.deleted.push({ id: "mod-1", deletedAt: times.createdAt });
      }),
    ).toBe("fine");
  });
});

describe("the records of a takeout as plain lists", () => {
  it("says of each record which car it is in, and puts them back", () => {
    const lists = toLists(garage.cars);
    expect(lists.cars.map((car) => car.id)).toEqual(["car-1", "car-2"]);
    expect("modifications" in lists.cars[0]).toBe(false);
    expect(lists.mods.map((mod) => [mod.id, mod.car])).toEqual([
      ["mod-1", "car-1"],
      ["mod-2", "car-1"],
    ]);
    expect(lists.readings.length).toBe(4);
    expect(lists.photos.every((photo) => photo.car === "car-1")).toBe(true);
    expect(fromLists(lists)).toEqual(garage.cars);
    expect(JSON.stringify(fromLists(lists))).toBe(JSON.stringify(garage.cars));
  });

  it("lists cars and their records oldest first, whatever order they come in, and leaves out a record of no car", () => {
    const lists = toLists(garage.cars);
    const [first, second] = lists.mods;
    const cars = fromLists({
      ...lists,
      cars: [lists.cars[1], { ...lists.cars[0], createdAt: "2026-10-01T00:00:00.000Z" }],
      mods: [
        { ...second, id: "b" },
        { ...second, id: "a" },
        { ...first, createdAt: "2026-10-31T00:00:00.000Z" },
        { ...first, id: "stray", car: "car-9" },
      ],
    });
    expect(cars.map((car) => car.id)).toEqual(["car-1", "car-2"]);
    expect(cars[0].modifications.map((mod) => mod.id)).toEqual(["mod-1", "a", "b"]);
    expect(cars[1].modifications).toEqual([]);
  });

  it("takes along the settings that are about the garage's money, and no other", () => {
    expect(
      ["currency", "monthlyBudget", "language", "distanceUnit", "volumeUnit", "economyStyle", "lastTakeout"].filter(isGarageSetting),
    ).toEqual(["currency", "monthlyBudget"]);
  });

  it("says which currency the amounts are in when none was chosen: the one the device shows, as what nobody chose", () => {
    const budget = { name: "monthlyBudget", value: "750", updatedAt: times.updatedAt };
    const automatic = { ...garage, settings: [budget] };
    expect(withCurrency(garage, "USD")).toEqual(garage); // reais were chosen
    expect(withCurrency(automatic, "USD").settings).toEqual([
      budget,
      { name: "currency", value: "USD", updatedAt: "1970-01-01T00:00:00.000Z" },
    ]);
    expect(withCurrency(automatic, "USD").deleted).toEqual(garage.deleted);
    // gone back to automatic: that was choosing what the device shows, then
    const backAt = "2026-11-05T10:00:00.000Z";
    const madeAutomatic = { ...automatic, deleted: [...garage.deleted, { id: settingUid("currency"), deletedAt: backAt }] };
    expect(withCurrency(madeAutomatic, "USD")).toEqual({
      ...automatic,
      settings: [budget, { name: "currency", value: "USD", updatedAt: backAt }],
    });
  });

  it("knows a saved name and a setting by what they are", () => {
    expect(termUid("category", "  Suspensão ")).toBe("term:category:suspensao");
    expect(termUid("category", "suspensao")).toBe(termUid("category", "SUSPENSÃO"));
    expect(settingUid("currency")).toBe("setting:currency");
  });
});

describe("where the photos go in a takeout", () => {
  const cars = toLists(garage.cars).cars;
  const shot = (id: string, car: string, modification?: string, createdAt = times.createdAt): UnplacedPhoto => ({
    id,
    car,
    modification,
    width: 1,
    height: 1,
    createdAt,
    updatedAt: createdAt,
  });
  const mods = [
    { id: "mod-1", name: "Coilovers" },
    { id: "mod-2", name: 'Escape 2" / Ação!' },
    { id: "mod-3", name: "ホイール" },
    { id: "mod-4", name: "2026-11-01" },
  ];
  const place = (photos: UnplacedPhoto[], among = cars) =>
    placePhotos(among, mods, photos).map((photo) => [photo.id, photo.file, photo.thumbnail]);

  it("gives each car a folder and names a photo after its modification, or the day it was added", () => {
    expect(place([shot("a", "car-1", "mod-1"), shot("b", "car-1"), shot("c", "car-2", undefined, "2026-12-24T23:59:59.000Z")])).toEqual([
      ["a", "photos/daily/coilovers.jpg", "thumbnails/daily/coilovers.jpg"],
      ["b", "photos/daily/2026-11-01.jpg", "thumbnails/daily/2026-11-01.jpg"],
      ["c", "photos/mazda-mx-5/2026-12-24.jpg", "thumbnails/mazda-mx-5/2026-12-24.jpg"],
    ]);
  });

  it("uses only letters, digits and dashes, and numbers the names that are taken", () => {
    const placed = place([
      shot("a", "car-1", "mod-2"),
      shot("b", "car-1", "mod-2"),
      shot("c", "car-1", "mod-3"),
      shot("d", "car-1", "mod-4"),
      shot("e", "car-1"),
      shot("f", "car-1", "mod-9"), // a modification that is not there
    ]);
    expect(placed.map(([, file]) => file)).toEqual([
      "photos/daily/escape-2-acao.jpg",
      "photos/daily/escape-2-acao-2.jpg",
      "photos/daily/modification.jpg",
      "photos/daily/2026-11-01.jpg",
      "photos/daily/2026-11-01-2.jpg",
      "photos/daily/2026-11-01-3.jpg",
    ]);
    expect(placed.every(([, file]) => /^[a-z0-9/-]+\.jpg$/.test(file))).toBe(true);
  });

  it("keeps two cars of the same name apart", () => {
    const twins = [
      { ...cars[0], id: "x", name: "Daily 2" },
      { ...cars[0], id: "y", name: "!!!", make: "", model: "", year: undefined, createdAt: "2026-11-01T12:00:01.000Z" },
      { ...cars[0], id: "z", name: "daily", createdAt: "2026-11-01T12:00:02.000Z" },
      { ...cars[0], id: "w", name: "DAILY", createdAt: "2026-11-01T12:00:03.000Z" },
      cars[0],
    ];
    const folders = place([shot("1", "car-1"), shot("2", "x"), shot("3", "y"), shot("4", "z"), shot("5", "w")], twins).map(([id, file]) => [
      id,
      file.split("/")[1],
    ]);
    expect(folders).toEqual([
      ["1", "daily"],
      ["2", "daily-2"],
      ["3", "car"],
      ["4", "daily-3"],
      ["5", "daily-4"],
    ]);
  });

  it("gives the same garage the same paths whatever order its records come in", () => {
    const photos = [shot("b", "car-1"), shot("a", "car-1"), shot("c", "car-1", undefined, "2026-10-31T10:00:00.000Z"), shot("d", "car-2")];
    const placed = place(photos);
    expect(placed.map(([id]) => id)).toEqual(["c", "a", "b", "d"]);
    expect(place([...photos].reverse(), [...cars].reverse())).toEqual(placed);
  });
});
