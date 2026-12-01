import { describe, expect, it } from "vitest";
import { asksForCar, targetCar } from "./target-car";

const cars = [{ id: 1 }, { id: 2 }, { id: 3 }];

describe("the car a quick add is for", () => {
  it("is the car in view, whatever was chosen before", () => {
    expect(targetCar(cars, 2, 3)).toEqual({ id: 2 });
    expect(asksForCar(cars, 2)).toBe(false);
  });

  it("is the one chosen earlier when no car is in view, and the first until one is chosen", () => {
    expect(targetCar(cars, undefined, 3)).toEqual({ id: 3 });
    expect(targetCar(cars, undefined, undefined)).toEqual({ id: 1 });
    expect(asksForCar(cars, undefined)).toBe(true);
  });

  it("does not follow a car that is gone", () => {
    expect(targetCar(cars, 9, 3)).toEqual({ id: 3 });
    expect(targetCar(cars, undefined, 9)).toEqual({ id: 1 });
    expect(asksForCar(cars, 9)).toBe(true);
  });

  it("asks nothing with one car, and has no car in an empty garage", () => {
    expect(asksForCar([{ id: 1 }], undefined)).toBe(false);
    expect(targetCar([], undefined, 1)).toBeUndefined();
    expect(asksForCar([], undefined)).toBe(false);
  });
});
