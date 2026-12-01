import { describe, expect, it } from "vitest";
import { allNeeds, canNeed, neededBy, needsOf, stillToDo, totalWithNeeds } from "./dependencies";
import type { Mod } from "./mod";

const mod = (id: number, dependsOn: number[], status: Mod["status"] = "planned", cost = 0): Mod => ({
  id,
  carId: 1,
  name: "m" + id,
  brand: "",
  category: "",
  priority: "medium",
  status,
  dates: {},
  expenses: cost > 0 ? [{ label: "", amount: cost }] : [],
  notes: "",
  links: [],
  dependsOn,
  createdAt: 0,
  updatedAt: 0,
});
const ids = (mods: Mod[]) => mods.map((m) => m.id);

describe("modifications that need others", () => {
  // wheels (1) need tires (2) and spacers (3); the tires need an alignment (4); 5 stands alone
  const wheels = mod(1, [2, 3], "bought", 4000);
  const tires = mod(2, [4], "planned", 2400);
  const spacers = mod(3, [], "installed", 300);
  const alignment = mod(4, [], "planned", 150);
  const alone = mod(5, []);
  const mods = [wheels, tires, spacers, alignment, alone];

  it("lists what a modification needs and what needs it", () => {
    expect(ids(needsOf(wheels, mods))).toEqual([2, 3]);
    expect(ids(needsOf(alone, mods))).toEqual([]);
    expect(ids(neededBy(tires, mods))).toEqual([1]);
    expect(ids(neededBy(wheels, mods))).toEqual([]);
  });

  it("skips a needed modification that no longer exists", () => {
    expect(ids(needsOf(mod(9, [2, 77]), mods))).toEqual([2]);
  });

  it("follows needs through other modifications, each once", () => {
    expect(ids(allNeeds(wheels, mods))).toEqual([2, 3, 4]);
    const diamond = [mod(1, [2, 3]), mod(2, [4]), mod(3, [4]), mod(4, [])];
    expect(ids(allNeeds(diamond[0], diamond))).toEqual([2, 3, 4]);
  });

  it("does not spin on a loop in the data", () => {
    const loop = [mod(1, [2]), mod(2, [1])];
    expect(ids(allNeeds(loop[0], loop))).toEqual([2]);
  });

  it("offers every other modification except the ones that need this one", () => {
    expect(ids(canNeed(undefined, mods))).toEqual([1, 2, 3, 4, 5]);
    expect(ids(canNeed(wheels, mods))).toEqual([2, 3, 4, 5]);
    expect(ids(canNeed(tires, mods))).toEqual([3, 4, 5]); // not the wheels: they need the tires
    expect(ids(canNeed(alignment, mods))).toEqual([3, 5]); // not the tires, nor the wheels through them
  });

  it("says what is left to do on a needed modification that has fallen behind", () => {
    expect(stillToDo(tires, wheels)).toBe("buy"); // wheels bought, tires only planned
    expect(stillToDo(spacers, wheels)).toBeUndefined(); // already installed
    expect(stillToDo(alignment, tires)).toBeUndefined(); // both planned
    expect(stillToDo({ status: "bought" }, { status: "installed" })).toBe("install");
    expect(stillToDo({ status: "planned" }, { status: "installed" })).toBe("buy");
  });

  it("adds up a modification with everything it needs", () => {
    expect(totalWithNeeds(wheels, mods)).toBe(4000 + 2400 + 300 + 150);
    expect(totalWithNeeds(alone, mods)).toBe(0);
  });
});
