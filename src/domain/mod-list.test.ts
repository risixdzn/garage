import { describe, expect, it } from "vitest";
import type { Mod } from "./mod";
import {
  DEFAULT_VIEW,
  applyView,
  categoriesOf,
  hasExtraFilters,
  matchesView,
  revealNew,
  withKnownCategory,
  withoutFilters,
  type ModListView,
} from "./mod-list";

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
const ids = (mods: Mod[]) => mods.map((m) => m.id);

describe("the list of modifications", () => {
  const mods = [
    mod(1, { name: "Wheels 17", category: "Rodas e pneus", priority: "high", expenses: cost(4000) }),
    mod(2, { name: "coilovers", category: "Suspensão", status: "installed", expenses: cost(5000) }),
    mod(3, { name: "Ártico intake", category: "suspensao", priority: "low", status: "bought", expenses: cost(800) }),
    mod(4, { name: "Wheels 9", priority: "high" }),
  ];

  it("shows everything, newest first, unless told otherwise", () => {
    expect(ids(applyView(mods, DEFAULT_VIEW, "pt-BR"))).toEqual([4, 3, 2, 1]);
    expect(hasExtraFilters(DEFAULT_VIEW)).toBe(false);
  });

  it("filters by step, category and priority, together", () => {
    expect(ids(applyView(mods, { sort: "newest", status: "installed" }, "pt-BR"))).toEqual([2]);
    expect(ids(applyView(mods, { sort: "newest", category: "Suspensão" }, "pt-BR"))).toEqual([3, 2]); // however it was spelled
    expect(ids(applyView(mods, { sort: "newest", priority: "high" }, "pt-BR"))).toEqual([4, 1]);
    expect(ids(applyView(mods, { sort: "newest", priority: "high", category: "rodas e pneus" }, "pt-BR"))).toEqual([1]);
    expect(ids(applyView(mods, { sort: "newest", status: "bought", priority: "high" }, "pt-BR"))).toEqual([]);
    expect(hasExtraFilters({ sort: "newest", status: "bought" })).toBe(false);
    expect(hasExtraFilters({ sort: "newest", priority: "low" })).toBe(true);
  });

  it("tells whether the filters would let a modification through", () => {
    const bought = { status: "bought" as const, category: "suspensao", priority: "low" as const };
    expect(matchesView(bought, DEFAULT_VIEW)).toBe(true);
    expect(matchesView(bought, { sort: "newest", category: "Suspensão", priority: "low", status: "bought" })).toBe(true);
    expect(matchesView(bought, { sort: "newest", category: "Freios" })).toBe(false);
    expect(matchesView(bought, { sort: "newest", status: "planned" })).toBe(false);
    expect(withoutFilters({ sort: "cost", status: "planned", category: "Freios", priority: "high" })).toEqual({ sort: "cost" });
  });

  it("takes the filters off when they would hide a modification that just arrived, and only then", () => {
    const installed: ModListView = { sort: "cost", status: "installed" };
    const planned = mod(5, { name: "Exhaust" });
    expect(revealNew(installed, mods, [...mods, planned])).toEqual({ sort: "cost" });
    // one that the filters show anyway changes nothing
    expect(revealNew(installed, mods, [...mods, mod(6, { status: "installed" })])).toBe(installed);
    // nor does an edit that makes a known one stop matching, or a deletion
    expect(revealNew(installed, mods, [mods[0], { ...mods[1], status: "bought" }, mods[2], mods[3]])).toBe(installed);
    expect(revealNew(installed, mods, mods.slice(1))).toBe(installed);
  });

  it("sorts by priority, cost or name; equals stay newest first", () => {
    // by priority, what is already installed goes last whatever its priority
    expect(ids(applyView(mods, { sort: "priority" }, "pt-BR"))).toEqual([4, 1, 3, 2]);
    expect(ids(applyView(mods, { sort: "cost" }, "pt-BR"))).toEqual([2, 1, 3, 4]);
    // accents and capitals don't decide the order, and 9 comes before 17
    expect(ids(applyView(mods, { sort: "name" }, "pt-BR"))).toEqual([3, 2, 4, 1]);
  });

  it("does not reorder the list it was given", () => {
    const before = ids(mods);
    applyView(mods, { sort: "cost" }, "pt-BR");
    expect(ids(mods)).toEqual(before);
  });

  it("lists the categories in use, each once, in alphabetical order", () => {
    expect(categoriesOf(mods, "pt-BR")).toEqual(["Rodas e pneus", "Suspensão"]);
    expect(categoriesOf([], "pt-BR")).toEqual([]);
  });

  it("drops a category filter that no modification has anymore", () => {
    const view = { sort: "cost" as const, category: "Freios", priority: "high" as const };
    const categories = categoriesOf(mods, "pt-BR");
    expect(withKnownCategory(view, categories)).toEqual({ sort: "cost", category: undefined, priority: "high" });
    const known = { sort: "cost" as const, category: "Suspensão" };
    expect(withKnownCategory(known, categories)).toBe(known);
    expect(withKnownCategory(DEFAULT_VIEW, categories)).toBe(DEFAULT_VIEW);
  });

  it("keeps a category filter in the spelling the list of categories offers", () => {
    const view = { sort: "newest" as const, category: "suspensao" };
    expect(withKnownCategory(view, ["Rodas e pneus", "Suspensão"])).toEqual({ sort: "newest", category: "Suspensão" });
  });
});
