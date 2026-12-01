import { describe, expect, it } from "vitest";
import type { Cost, Recurring } from "@/domain/costs";
import { endedOn, nextDue, recurringRows } from "./recurring-list";

const today = "2026-11-26";
const recurring = (id: number, change: Partial<Recurring> = {}): Recurring => ({
  id,
  carId: 1,
  type: "insurance",
  amount: 900,
  months: [2, 5, 8, 11],
  start: "2026-02-10",
  note: "",
  createdAt: 0,
  ...change,
});
const settled = (recurringId: number, due: string): Cost => ({
  id: 1,
  carId: 1,
  type: "insurance",
  amount: 0,
  date: due,
  note: "",
  recurringId,
  due,
  skipped: true,
  createdAt: 0,
});

describe("the list of recurring costs", () => {
  it("counts a cost as ended once its end day has come", () => {
    expect(endedOn(recurring(1, { end: today }), today)).toBe(today);
    expect(endedOn(recurring(1, { end: "2026-12-01" }), today)).toBeUndefined();
    expect(endedOn(recurring(1), today)).toBeUndefined();
  });

  it("shows the next payment from today on, skipping the ones already settled", () => {
    expect(nextDue(recurring(1), [], today)).toBe("2027-02-10");
    expect(nextDue(recurring(1, { months: [11], start: "2026-11-26" }), [], today)).toBe(today);
    expect(nextDue(recurring(1, { months: [11], start: "2026-11-26" }), [settled(1, today)], today)).toBe("2027-11-26");
    expect(nextDue(recurring(1, { months: [11], start: "2026-11-26" }), [settled(2, today)], today)).toBe(today);
    expect(nextDue(recurring(1, { end: "2027-01-31" }), [], today)).toBeUndefined();
  });

  it("lists the running ones by their next payment, those with none after them, and the ended ones last, latest first", () => {
    const rows = recurringRows(
      [
        recurring(1, { end: "2026-03-01" }),
        recurring(2),
        recurring(3, { end: "2027-01-31" }),
        recurring(4, { months: [12], start: "2026-12-05" }),
        recurring(5, { end: "2026-10-01" }),
      ],
      [],
      today,
    );
    expect(rows.map((row) => [row.recurring.id, row.next, row.endedOn])).toEqual([
      [4, "2026-12-05", undefined],
      [2, "2027-02-10", undefined],
      [3, undefined, undefined],
      [5, undefined, "2026-10-01"],
      [1, undefined, "2026-03-01"],
    ]);
  });
});
