import { describe, expect, it } from "vitest";
import { dayNumber } from "@/domain/mileage";
import { timeTicks } from "./time-ticks";

// days and months as they are, so a label shows what it was made from
const format = { day: (day: string) => day, month: (month: string) => month };
const labels = (from: string, to: string) => timeTicks(from, to, format).map((tick) => tick.label);

describe("time ticks under a chart", () => {
  it("marks the two ends by day within a month or two", () => {
    expect(timeTicks("2026-03-10", "2026-04-20", format)).toEqual([
      { x: dayNumber("2026-03-10"), label: "2026-03-10" },
      { x: dayNumber("2026-04-20"), label: "2026-04-20" },
    ]);
  });

  it("spreads months out evenly over up to two years, January shown as its year", () => {
    // 15 months in view: every fourth, counted from January
    expect(timeTicks("2025-11-15", "2027-01-15", format)).toEqual([
      { x: dayNumber("2026-01-01"), label: "2026" },
      { x: dayNumber("2026-05-01"), label: "2026-05" },
      { x: dayNumber("2026-09-01"), label: "2026-09" },
      { x: dayNumber("2027-01-01"), label: "2027" },
    ]);
    // few enough months for each to have its tick; the first is left to the axis's start
    expect(labels("2026-03-10", "2026-06-20")).toEqual(["2026-04", "2026-05", "2026-06"]);
  });

  it("marks the start of each year over more than two years, skipping some when they are many", () => {
    expect(labels("2023-06-01", "2026-08-01")).toEqual(["2024", "2025", "2026"]);
    expect(labels("2015-06-01", "2026-08-01")).toEqual(["2016", "2019", "2022", "2025"]);
    expect(timeTicks("2023-06-01", "2026-08-01", format)[0].x).toBe(dayNumber("2024-01-01"));
  });
});
