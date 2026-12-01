import { describe, expect, it } from "vitest";
import { extent, linearScale, linePath, nearestIndex, niceTicks } from "./scale";

describe("chart scales", () => {
  it("picks round ticks that cover the values", () => {
    expect(niceTicks(30_000, 34_300, 3)).toEqual([30_000, 32_500, 35_000]);
    expect(niceTicks(31_200, 40_000, 3)).toEqual([30_000, 35_000, 40_000]);
    expect(niceTicks(0, 100, 5)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(9.2, 12.7, 3)).toEqual([9, 10, 11, 12, 13]);
    // not 0 / 100.000 / 200.000, which would leave half the chart empty
    expect(niceTicks(5_000, 108_000, 3)).toEqual([0, 50_000, 100_000, 150_000]);
    expect(niceTicks(0.1, 0.3, 3)).toEqual([0.1, 0.2, 0.3]);
  });

  it("spreads equal ends apart", () => {
    expect(niceTicks(11, 11, 3)).toEqual([9, 10, 11, 12, 13]);
    expect(niceTicks(0, 0, 3)).toEqual([-1, 0, 1]);
  });

  it("maps a domain onto a range", () => {
    const scale = linearScale([30_000, 35_000], [160, 0]);
    expect(scale(30_000)).toBe(160);
    expect(scale(35_000)).toBe(0);
    expect(scale(32_500)).toBe(80);
    expect(linearScale([5, 5], [0, 100])(5)).toBe(50);
  });

  it("finds the ends and the nearest value", () => {
    expect(extent([3, 1, 2])).toEqual([1, 3]);
    expect(extent([])).toEqual([0, 0]);
    expect(nearestIndex([0, 10, 20], 14)).toBe(1);
    expect(nearestIndex([0, 10, 10], 12)).toBe(1);
    expect(nearestIndex([], 3)).toBe(-1);
  });

  it("draws a path through points", () => {
    expect(
      linePath([
        { x: 0, y: 1 },
        { x: 2, y: 3 },
      ]),
    ).toBe("M0,1L2,3");
    expect(linePath([])).toBe("");
  });
});
