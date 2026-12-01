import { describe, expect, it } from "vitest";
import type { Mod } from "./mod";
import type { DuePayment } from "./costs";
import { garageAttention, modsOverview, overviewTotals, suggestions, type Attention } from "./overview";

const mod = (id: number, fields: Partial<Mod>): Mod => ({
  id,
  carId: 1,
  name: "m" + id,
  brand: "",
  category: "",
  priority: "medium",
  status: "planned",
  dates: {},
  expenses: [],
  notes: "",
  links: [],
  dependsOn: [],
  createdAt: id,
  updatedAt: id,
  ...fields,
});
const cost = (amount: number) => [{ label: "", amount }];
const TODAY = "2026-11-24";

const mods = [
  mod(1, {
    name: "Coilovers",
    category: "Suspensão",
    status: "installed",
    dates: { bought: "2026-01-10", installed: "2026-02-05" },
    expenses: cost(5400),
  }),
  mod(2, {
    name: "Rodas",
    category: "Rodas e pneus",
    status: "bought",
    dates: { bought: "2026-03-15" },
    expenses: cost(4000),
    dependsOn: [3],
    priority: "high",
  }),
  mod(3, { name: "Pneus", category: "rodas e pneus", status: "planned", expenses: cost(2400), priority: "high" }),
  mod(4, { name: "Escape", status: "installed", dates: { installed: "2024-06-01" }, expenses: cost(1800) }),
  mod(5, { name: "Barra", category: "Suspensão", status: "bought", dates: { bought: "2026-02-01" }, expenses: cost(300) }),
  mod(6, { name: "Adesivo", priority: "low", expenses: cost(50) }),
  mod(7, { name: "Volante", priority: "high", expenses: cost(900) }),
];

describe("a car's overview", () => {
  const overview = modsOverview(mods, TODAY);

  it("adds up the money, now and lately", () => {
    expect(overview).toMatchObject({ spent: 11500, planned: 3350, counts: { planned: 3, bought: 2, installed: 2 } });
    expect(overview.spentLately).toBe(5400 + 4000 + 300); // the exhaust was two years ago
  });

  it("lists what is on the shelf, bought first first, and what comes next by priority then cost", () => {
    expect(overview.onShelf.map((m) => m.name)).toEqual(["Barra", "Rodas"]);
    expect(overview.onShelfCost).toBe(4300);
    expect(overview.nextUp.map((m) => m.name)).toEqual(["Volante", "Pneus", "Adesivo"]);
  });

  it("leaves undated purchases out of lately and last on the shelf, and a blank category with the uncategorised", () => {
    const extra = modsOverview([...mods, mod(8, { status: "bought", category: "  ", expenses: cost(100) })], TODAY);
    expect(extra.spentLately).toBe(overview.spentLately);
    expect(extra.onShelf.map((m) => m.name)).toEqual(["Barra", "Rodas", "m8"]);
    expect(extra.byCategory.find((each) => each.category === "")).toEqual({ category: "", spent: 1900, planned: 950 });
  });

  it("finds the needs that fell behind", () => {
    expect(overview.waiting.map((w) => [w.mod.name, w.need.name, w.toDo])).toEqual([["Rodas", "Pneus", "buy"]]);
  });

  it("splits spending by category, however it was spelled, the biggest first", () => {
    expect(overview.byCategory).toEqual([
      { category: "Rodas e pneus", spent: 4000, planned: 2400 },
      { category: "Suspensão", spent: 5700, planned: 0 },
      { category: "", spent: 1800, planned: 950 },
    ]);
    expect(modsOverview([], TODAY)).toMatchObject({
      spent: 0,
      planned: 0,
      onShelf: [],
      nextUp: [],
      waiting: [],
      byCategory: [],
    });
  });

  it("suggests the most pressing things first, each kind once, a few at a time", () => {
    const signals = {
      overview,
      mileage: { reminder: { due: true as const, daysSince: 45 }, outlook: { state: "soon" as const } },
    };
    expect(suggestions(signals).map((s) => s.kind)).toEqual(["service", "reading", "waiting", "onShelf"]);
    expect(suggestions(signals, 10).map((s) => s.kind)).toEqual(["service", "reading", "waiting", "onShelf", "nextUp"]);
    expect(suggestions(signals, 0)).toEqual([]);
    const none = modsOverview([], TODAY);
    expect(suggestions({ overview: none, mileage: { reminder: { due: false } } })).toEqual([{ kind: "firstReading" }]);
    expect(suggestions({ overview: none, mileage: { reminder: { due: false, daysSince: 3 } } })).toEqual([{ kind: "firstService" }]);
    expect(suggestions({ overview: none, mileage: { reminder: { due: false, daysSince: 3 }, outlook: { state: "ok" } } })).toEqual([]);
    // nothing is said about the mileage until it is known
    expect(suggestions({ overview: none })).toEqual([]);
  });

  it("gathers what needs attention across cars, the most pressing first: services, payments about to be due, the rest", () => {
    const quiet = {
      name: "quiet",
      signals: {
        overview: modsOverview([mods[6]], TODAY),
        mileage: { reminder: { due: false as const, daysSince: 3 }, outlook: { state: "soon" as const } },
      },
    };
    const busy = {
      name: "busy",
      signals: { overview, mileage: { reminder: { due: false as const, daysSince: 3 }, outlook: { state: "overdue" as const } } },
    };
    const insurance: DuePayment = {
      recurring: { id: 1, carId: 1, type: "insurance", amount: 900, months: [12], start: "2025-12-01", note: "", createdAt: 0 },
      due: "2026-12-01",
    };
    const line = (item: Attention<{ name: string }>) =>
      item.kind === "payment" ? item.payment.due : item.entry.name + " " + item.suggestion.kind;
    expect(garageAttention([quiet, busy], []).map(line)).toEqual([
      "busy service",
      "quiet service",
      "busy waiting",
      "busy onShelf",
      "quiet nextUp",
      "busy nextUp",
    ]);
    expect(garageAttention([quiet, busy], [insurance]).map(line).slice(0, 4)).toEqual([
      "busy service",
      "quiet service",
      "2026-12-01",
      "busy waiting",
    ]);
    expect(garageAttention([], [insurance]).map(line)).toEqual(["2026-12-01"]);
    expect(garageAttention([], [])).toEqual([]);
  });

  it("adds the cars' overviews up for the garage", () => {
    const totals = overviewTotals([overview, modsOverview([mods[6]], TODAY)]);
    expect(totals).toMatchObject({ spent: 11500, planned: 3350 + 900, counts: { planned: 4, bought: 2, installed: 2 }, onShelfCost: 4300 });
    expect(totals.onShelf).toHaveLength(2);
    expect(overviewTotals([])).toMatchObject({ spent: 0, planned: 0, onShelf: [], counts: { planned: 0, bought: 0, installed: 0 } });
  });
});
