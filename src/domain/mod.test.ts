import { describe, expect, it } from "vitest";
import { countByStatus, estimateOnLeavingPlan, modTotal, progressByCar, spending, versusEstimate, type Mod } from "./mod";

const mod = (id: number, carId: number, status: Mod["status"], amounts: number[]): Mod => ({
  id,
  carId,
  name: "m" + id,
  brand: "",
  category: "",
  priority: "medium",
  status,
  dates: {},
  expenses: amounts.map((amount) => ({ label: "", amount })),
  notes: "",
  links: [],
  dependsOn: [],
  createdAt: 0,
  updatedAt: 0,
});

describe("modifications", () => {
  const mods = [
    mod(1, 1, "planned", [100, 50]),
    mod(2, 1, "bought", [300]),
    mod(3, 1, "installed", [20.5, 4.5]),
    mod(4, 2, "installed", []),
  ];

  it("adds up expenses", () => {
    expect(modTotal(mods[0])).toBe(150);
    expect(modTotal(mods[3])).toBe(0);
  });
  it("splits spending into spent (bought and installed) and still planned", () => {
    expect(spending(mods)).toEqual({ spent: 325, planned: 150 });
    expect(spending([])).toEqual({ spent: 0, planned: 0 });
  });
  it("counts by step and by car", () => {
    expect(countByStatus(mods)).toEqual({ planned: 1, bought: 1, installed: 2 });
    const byCar = progressByCar(mods);
    expect(byCar.get(1)).toEqual({ installed: 1, toDo: 2 });
    expect(byCar.get(2)).toEqual({ installed: 1, toDo: 0 });
    expect(byCar.get(3)).toBeUndefined();
  });
  it("keeps what a planned modification adds up to as its estimate when it moves on", () => {
    expect(estimateOnLeavingPlan(mods[0])).toBe(150);
    expect(estimateOnLeavingPlan(mod(5, 1, "planned", []))).toBeUndefined(); // no price yet: nothing to compare with
    expect(estimateOnLeavingPlan(mods[1])).toBeUndefined(); // added straight as bought
    expect(estimateOnLeavingPlan({ ...mods[1], estimate: 250 })).toBe(250); // already past Planned: its own stays
  });
  it("compares the real cost with the estimate", () => {
    expect(versusEstimate(1120, 1000)).toEqual({ difference: 120, ratio: 0.12 });
    expect(versusEstimate(700, 1000)).toEqual({ difference: -300, ratio: -0.3 });
    expect(versusEstimate(0.1 + 0.2, 0.3)).toEqual({ difference: 0, ratio: 0 }); // to the cent: sums of cents are not exact
  });
});
