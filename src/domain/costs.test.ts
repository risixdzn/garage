import { describe, expect, it } from "vitest";
import { addToMonth, dayInMonth, monthsBetween } from "./dates";
import { dueDays, duePayments, monthsEvery, type Cost, type Recurring } from "./costs";

const insurance: Recurring = {
  id: 1,
  carId: 1,
  type: "insurance",
  amount: 900,
  months: [1, 4, 7, 10],
  start: "2026-01-31",
  note: "",
  createdAt: 0,
};

describe("months", () => {
  it("count and move across years, and clamp to a month's last day", () => {
    expect(addToMonth("2026-11", 2)).toBe("2027-01");
    expect(addToMonth("2026-01", -1)).toBe("2025-12");
    expect(addToMonth("2026-01", -25)).toBe("2023-12");
    expect(monthsBetween("2025-12", "2026-02")).toBe(3);
    expect(dayInMonth("2026-02", 31)).toBe("2026-02-28");
    expect(dayInMonth("2028-02", 31)).toBe("2028-02-29");
  });
});

describe("recurring costs", () => {
  it("fall due in their months, on the first payment's day or the month's last", () => {
    expect(dueDays(insurance, "2026-01-01", "2026-12-31")).toEqual(["2026-01-31", "2026-04-30", "2026-07-31", "2026-10-31"]);
    expect(dueDays(insurance, "2026-05-01", "2027-02-01")).toEqual(["2026-07-31", "2026-10-31", "2027-01-31"]);
    expect(dueDays(insurance, "2020-01-01", "2025-12-31")).toEqual([]);
    expect(dueDays({ ...insurance, end: "2026-08-01" }, "2026-01-01", "2027-12-31")).toHaveLength(3);
  });

  it("count by themselves, unless a stored payment stands in for one", () => {
    const paidLate: Cost = {
      id: 5,
      carId: 1,
      type: "insurance",
      amount: 950,
      date: "2026-05-03",
      note: "",
      recurringId: 1,
      due: "2026-04-30",
      createdAt: 0,
    };
    const skipped: Cost = { ...paidLate, id: 6, due: "2026-07-31", skipped: true, amount: 0 };
    expect(duePayments([insurance], [paidLate, skipped], "2026-01-01", "2026-12-31").map((p) => p.due)).toEqual([
      "2026-01-31",
      "2026-10-31",
    ]);
  });

  it("leave the days before `since` to the payments stored when an edit kept the past", () => {
    expect(dueDays({ ...insurance, since: "2026-11-27" }, "2026-01-01", "2027-12-31")).toEqual([
      "2027-01-31",
      "2027-04-30",
      "2027-07-31",
      "2027-10-31",
    ]);
  });

  it("make schedules from the first payment's month", () => {
    expect(monthsEvery(1, 5)).toHaveLength(12);
    expect(monthsEvery(3, 11)).toEqual([2, 5, 8, 11]);
    expect(monthsEvery(12, 3)).toEqual([3]);
  });
});
