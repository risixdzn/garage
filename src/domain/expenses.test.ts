import { describe, expect, it } from "vitest";
import type { Cost, Recurring } from "./costs";
import type { Mod } from "./mod";
import {
  barsFor,
  byCategory,
  compareEstimates,
  expenseRecords,
  inPeriod,
  isUnderWay,
  monthlyPace,
  overrun,
  periodOf,
  shiftPeriod,
  startsAfter,
  summarizeExpenses,
  upcoming,
  withKind,
  yearEnd,
  type ExpenseRecord,
  type Insight,
  type Spending,
} from "./expenses";

const mod = (id: number, fields: Partial<Mod>): Mod => ({
  id,
  carId: 1,
  name: "m" + id,
  brand: "",
  category: "",
  priority: "medium",
  status: "bought",
  dates: {},
  expenses: [],
  notes: "",
  links: [],
  dependsOn: [],
  createdAt: id,
  updatedAt: id,
  ...fields,
});
const cost = (...amounts: number[]) => amounts.map((amount, i) => ({ label: "e" + i, amount }));
const TODAY = "2026-11-26";
const only = (list: readonly Mod[]): Spending => ({ mods: list, costs: [], recurring: [] });
const nameOf = (record: ExpenseRecord) => (record.source.kind === "mod" ? record.source.mod.name : record.on.kind);

const mods = [
  mod(1, {
    name: "Coilovers",
    category: "Suspensão",
    status: "installed",
    dates: { bought: "2026-01-10", installed: "2026-02-05" },
    expenses: cost(5400, 600),
    estimate: 5000,
  }),
  mod(2, { name: "Rodas", category: "Rodas", dates: { bought: "2026-11-03" }, expenses: cost(4000), estimate: 4200 }),
  mod(3, {
    name: "Turbo",
    category: "Motor",
    status: "installed",
    dates: { installed: "2025-12-20" },
    expenses: cost(12000, 0),
    estimate: 10000,
  }),
  mod(4, { name: "Pneus", category: "Rodas", status: "planned", expenses: cost(2400) }),
  mod(5, { name: "Escape", category: "motor", status: "installed", dates: {}, expenses: cost(1800) }),
  mod(6, { name: "Barra", category: "Suspensão", dates: { bought: "2026-11-20" }, expenses: cost(300), estimate: 250 }),
];

describe("expense records", () => {
  it("lists each expense of what was bought or installed, dated by the purchase, the newest first and the undated last", () => {
    const records = expenseRecords(only(mods), TODAY);
    expect(records.map((r) => [nameOf(r), r.amount, r.day])).toEqual([
      ["Barra", 300, "2026-11-20"],
      ["Rodas", 4000, "2026-11-03"],
      ["Coilovers", 5400, "2026-01-10"],
      ["Coilovers", 600, "2026-01-10"],
      ["Turbo", 12000, "2025-12-20"],
      ["Escape", 1800, undefined],
    ]);
  });
});

describe("periods", () => {
  it("finds, moves and matches months and years", () => {
    const november = periodOf("month", TODAY);
    expect(november).toEqual({ kind: "month", month: "2026-11" });
    expect(shiftPeriod(november, 2)).toEqual({ kind: "month", month: "2027-01" });
    expect(shiftPeriod(periodOf("year", TODAY), -1)).toEqual({ kind: "year", year: "2025" });
    expect(shiftPeriod({ kind: "all" }, 1)).toEqual({ kind: "all" });
    expect(inPeriod(november, "2026-11-30")).toBe(true);
    expect(inPeriod(november, "2026-12-01")).toBe(false);
    expect(inPeriod(november, undefined)).toBe(false);
    expect(inPeriod({ kind: "all" }, undefined)).toBe(true);
    expect(isUnderWay(november, TODAY)).toBe(true);
    expect(isUnderWay(shiftPeriod(november, -1), TODAY)).toBe(false);
    expect(startsAfter(november, "2026-10-31")).toBe(true);
    expect(startsAfter(november, "2026-11-01")).toBe(false);
    expect(startsAfter({ kind: "year", year: "2026" }, "2025-12-31")).toBe(true);
    expect(startsAfter(november, undefined)).toBe(false);
    expect(withKind(shiftPeriod(november, -14), "year", TODAY)).toEqual({ kind: "year", year: "2025" });
    expect(withKind({ kind: "year", year: "2025" }, "month", TODAY)).toEqual({ kind: "month", month: "2025-12" });
    expect(withKind({ kind: "year", year: "2026" }, "month", TODAY)).toEqual(november);
    expect(withKind({ kind: "all" }, "month", TODAY)).toEqual(november);
    expect(withKind(november, "month", TODAY)).toBe(november);
  });

  it("gives the bars around a period: twelve months up to a month, a year's months, or every year", () => {
    const records = expenseRecords(only(mods), TODAY);
    const months = barsFor({ kind: "month", month: "2026-11" }, records, [], TODAY);
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ period: { kind: "month", month: "2025-12" }, amount: 12000, ahead: 0 });
    expect(months[11]).toEqual({ period: { kind: "month", month: "2026-11" }, amount: 4300, ahead: 0 });
    expect(barsFor({ kind: "year", year: "2026" }, records, [], TODAY)[0].period).toEqual({ kind: "month", month: "2026-01" });
    // another month of the same stretch keeps the same bars; one before it moves to the twelve before
    expect(barsFor({ kind: "month", month: "2026-03" }, records, [], TODAY)).toEqual(months);
    expect(barsFor({ kind: "month", month: "2025-11" }, records, [], TODAY)[11].period).toEqual({ kind: "month", month: "2025-11" });
    expect(barsFor({ kind: "month", month: "2025-10" }, records, [], TODAY)[11].period).toEqual({ kind: "month", month: "2025-11" });
    expect(barsFor({ kind: "all" }, records, [], TODAY).map((bar) => bar.amount)).toEqual([12000, 10300]);
    expect(barsFor({ kind: "all" }, [], [], TODAY)).toEqual([]);
  });
});

describe("pace and projections", () => {
  it("spreads the last twelve months over the months since the first expense", () => {
    const records = expenseRecords(only(mods), TODAY);
    // Dec 2025 to Nov 2026: twelve months, 22300 dated
    expect(monthlyPace(records, TODAY)).toEqual({ amount: 22300 / 12, months: 12 });
    // the first expense in November 2026: 4700 over the nine months to July 2027
    const recent = expenseRecords(only([mods[1], mod(41, { dates: { bought: "2026-12-15" }, expenses: cost(700) })]), TODAY);
    expect(monthlyPace(recent, "2027-07-01")).toEqual({ amount: 4700 / 9, months: 9 });
    // not a habit yet: nothing until the expenses span three months, with money in two of them
    expect(monthlyPace(recent, "2026-12-20")).toBeUndefined();
    expect(monthlyPace(recent, "2027-01-01")).toEqual({ amount: 4700 / 3, months: 3 });
    expect(monthlyPace(expenseRecords(only([mods[1], mods[5]]), TODAY), "2027-03-01")).toBeUndefined();
    expect(monthlyPace([], TODAY)).toBeUndefined();
    expect(yearEnd(records, TODAY, 1000, [])).toBe(10300 + 1000);
    // money dated later this year counts, and the months up to it need no estimate
    const ahead = [...records, ...expenseRecords(only([mod(42, { dates: { bought: "2026-12-20" }, expenses: cost(5000) })]), TODAY)];
    expect(yearEnd(ahead, TODAY, 1000, [])).toBe(10300 + 5000);
  });
});

describe("categories and estimates", () => {
  it("adds up by category, however it was spelled", () => {
    expect(byCategory(expenseRecords(only(mods), TODAY))).toEqual([
      { on: { kind: "category", name: "Motor" }, amount: 13800 },
      { on: { kind: "category", name: "Suspensão" }, amount: 6300 },
      { on: { kind: "category", name: "Rodas" }, amount: 4000 },
    ]);
  });

  it("compares what was expected with what it cost, the biggest differences first", () => {
    const estimates = compareEstimates(mods);
    expect(estimates.rows.map((row) => [row.mod.name, row.estimate, row.actual])).toEqual([
      ["Turbo", 10000, 12000],
      ["Coilovers", 5000, 6000],
      ["Rodas", 4200, 4000],
      ["Barra", 250, 300],
    ]);
    expect(overrun(estimates)).toBeCloseTo(22300 / 19450);
    expect(estimates.change).toBeCloseTo(22300 / 19450 - 1);
    expect(compareEstimates([]).change).toBeUndefined();
    // bought, but what it cost is not typed in yet
    expect(compareEstimates([mod(40, { estimate: 500 })]).rows).toEqual([]);
    expect(overrun(compareEstimates(mods.slice(0, 2)))).toBeUndefined();
  });
});

describe("running costs", () => {
  const insurance: Recurring = {
    id: 1,
    carId: 1,
    type: "insurance",
    amount: 900,
    months: [1, 4, 7, 10],
    start: "2026-01-15",
    note: "",
    createdAt: 0,
  };
  const ipva: Recurring = { id: 2, carId: 1, type: "tax", amount: 3200, months: [1], start: "2026-01-20", note: "", createdAt: 0 };
  const fuel = (id: number, date: string, amount: number): Cost => ({ id, carId: 1, type: "fuel", amount, date, note: "", createdAt: 0 });
  const paidLate: Cost = { ...fuel(10, "2026-04-20", 950), type: "insurance", recurringId: 1, due: "2026-04-15" };
  const skipped: Cost = { ...fuel(11, "2026-07-15", 0), type: "insurance", recurringId: 1, due: "2026-07-15", skipped: true };
  const spending: Spending = {
    mods: [],
    costs: [fuel(1, "2026-09-02", 250), fuel(2, "2026-10-05", 300), fuel(3, "2026-11-10", 280), paidLate, skipped],
    recurring: [insurance, ipva],
  };

  it("count one-off payments, stored payments, and recurring ones due so far by themselves", () => {
    const records = expenseRecords(spending, TODAY);
    expect(records.map((r) => [r.on.kind === "cost" && r.on.type, r.amount, r.day, r.recurring])).toEqual([
      ["fuel", 280, "2026-11-10", false],
      ["insurance", 900, "2026-10-15", true],
      ["fuel", 300, "2026-10-05", false],
      ["fuel", 250, "2026-09-02", false],
      ["insurance", 0, "2026-07-15", true],
      ["insurance", 950, "2026-04-20", true],
      ["tax", 3200, "2026-01-20", true],
      ["insurance", 900, "2026-01-15", true],
    ]);
    expect(upcoming(spending, TODAY, "2027-01-31").map((p) => [p.recurring.type, p.due])).toEqual([
      ["insurance", "2027-01-15"],
      ["tax", "2027-01-20"],
    ]);
  });

  it("add up by kind, project the year with what is still due, and tell what keeping the car takes a month", () => {
    const summary = summarizeExpenses(spending, { kind: "year", year: "2026" }, TODAY, 1000);
    expect(summary.total).toBe(280 + 900 + 300 + 250 + 950 + 3200 + 900);
    expect(summary.categories.map((c) => c.on)).toEqual([
      { kind: "cost", type: "tax" },
      { kind: "cost", type: "insurance" },
      { kind: "cost", type: "fuel" },
    ]);
    // nothing more is due this year; fuel runs at 830 over three months
    expect(summary.insights.find((i) => i.kind === "yearEnd")).toMatchObject({ projected: summary.total + (830 / 3) * 1 });
    // fuel 830/3 a month, plus insurance 4 × 900 and IPVA 3200 in the next twelve months
    expect(summary.running).toBeCloseTo(830 / 3 + (3600 + 3200) / 12);
    // a payment settled ahead of time still counts in what keeping the car takes
    const early: Cost = { ...fuel(12, "2026-11-20", 1000), type: "insurance", recurringId: 1, due: "2027-01-15" };
    const withEarly = summarizeExpenses({ ...spending, costs: [...spending.costs, early] }, { kind: "year", year: "2026" }, TODAY, 1000);
    expect(withEarly.running).toBeCloseTo(830 / 3 + (2700 + 1000 + 3200) / 12);
    expect(summary.insights.find((i) => i.kind === "running")).toMatchObject({ overBudget: false });
    // the next sixty days reach into January
    expect(summary.upcoming.map((p) => p.due)).toEqual(["2027-01-15", "2027-01-20"]);
  });

  it("leave the planned modifications what the budget has left after them, and don't make a due month look unusual", () => {
    const withMods: Spending = { ...spending, mods: [mod(50, { status: "planned", expenses: cost(3000) })] };
    const summary = summarizeExpenses(withMods, { kind: "month", month: "2026-11" }, TODAY, 1000);
    // a payment marked as not made is listed without counting as an expense
    const notMade: Cost = { ...fuel(13, "2026-11-10", 0), skipped: true };
    const withNotMade = summarizeExpenses({ ...withMods, costs: [...withMods.costs, notMade] }, { kind: "month", month: "2026-11" }, TODAY);
    expect(withNotMade.records).toHaveLength(summary.records.length + 1);
    expect(withNotMade.count).toBe(summary.count);
    expect(summary.backlog.perMonth).toBeCloseTo(1000 - summary.running);
    const tight = summarizeExpenses(withMods, { kind: "month", month: "2026-11" }, TODAY, 500);
    expect(tight.backlog.until).toBeUndefined();
    expect(tight.insights.find((i) => i.kind === "running")).toMatchObject({ overBudget: true });
    const january = summarizeExpenses(spending, { kind: "month", month: "2026-01" }, TODAY);
    expect(january.insights.map((i) => i.kind)).not.toContain("aboveUsual");
  });
});

describe("the summary", () => {
  const kinds = (insights: Insight[]) => insights.map((insight) => insight.kind);

  it("holds a month against the budget and the usual month", () => {
    const summary = summarizeExpenses(only(mods), { kind: "month", month: "2026-11" }, TODAY, 2000);
    expect(summary.total).toBe(4300);
    expect(summary.budget).toBe(2000);
    expect(kinds(summary.insights)).toEqual(["aboveUsual", "topCategory", "estimates", "categoryOverrun", "backlog", "undated"]);
    expect(summary.insights[2]).toMatchObject({ kind: "estimates", verdict: "over", count: 4 });
  });

  it("projects the year and says how long the planned list takes", () => {
    const summary = summarizeExpenses(only(mods), { kind: "year", year: "2026" }, TODAY, 3000);
    expect(summary.budget).toBe(36000);
    expect(summary.barBudget).toBe(3000);
    expect(summary.firstDay).toBe("2025-12-20");
    const yearEndInsight = summary.insights.find((insight) => insight.kind === "yearEnd");
    expect(yearEndInsight).toEqual({ kind: "yearEnd", year: "2026", projected: 10300 + 22300 / 12, yearBudget: 36000 });
    // 2400 planned, likely ~2752 at the usual overrun: paid within the month after at 3000 a month
    expect(summary.backlog.until).toBe("2026-12");
    expect(summary.insights.find((insight) => insight.kind === "backlog")).toMatchObject({ byBudget: true, perMonth: 3000 });
  });

  it("says nothing about a budget where none applies, and counts undated money only in all of it", () => {
    const summary = summarizeExpenses(only(mods), { kind: "all" }, TODAY);
    expect(summary.total).toBe(24100);
    expect(summary.budget).toBeUndefined();
    expect(kinds(summary.insights)).not.toContain("undated");
    expect(summary.insights.find((insight) => insight.kind === "backlog")).toMatchObject({ byBudget: false });
  });

  it("calls out a category only when it clearly leads", () => {
    const even = [
      mod(20, { category: "Motor", dates: { bought: "2026-11-02" }, expenses: cost(510) }),
      mod(21, { category: "Rodas", dates: { bought: "2026-11-03" }, expenses: cost(490) }),
    ];
    const kindsIn = (list: Mod[]) => kinds(summarizeExpenses(only(list), { kind: "month", month: "2026-11" }, TODAY).insights);
    expect(kindsIn(even)).not.toContain("topCategory");
    expect(kindsIn([...even, mod(22, { category: "Motor", dates: { bought: "2026-11-04" }, expenses: cost(600) })])).toContain(
      "topCategory",
    );
    // a refund in another category does not make a share above everything
    const refund = [even[0], mod(23, { category: "Rodas", dates: { bought: "2026-11-05" }, expenses: cost(-400) })];
    expect(kindsIn(refund)).not.toContain("topCategory");
  });

  it("holds only recent months against the usual one, and gives no far-off date for the planned list", () => {
    const old = summarizeExpenses(
      only([...mods, mod(30, { dates: { bought: "2020-05-01" }, expenses: cost(30000) })]),
      { kind: "month", month: "2020-05" },
      TODAY,
    );
    expect(kinds(old.insights)).not.toContain("aboveUsual");
    const huge = [...mods, mod(31, { status: "planned", expenses: cost(10_000_000) })];
    const summary = summarizeExpenses(only(huge), { kind: "month", month: "2026-11" }, TODAY, 100);
    expect(summary.backlog.until).toBeUndefined();
    expect(kinds(summary.insights)).not.toContain("backlog");
  });

  it("stays quiet with nothing to go on", () => {
    const summary = summarizeExpenses(only([]), { kind: "month", month: "2026-11" }, TODAY);
    expect(summary).toMatchObject({ records: [], total: 0, insights: [], categories: [] });
    expect(summary.bars.every((bar) => bar.amount === 0)).toBe(true);
  });
});
