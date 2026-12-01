import { describe, expect, it } from "vitest";
import { CAR_TABS, carTabPath, parseRoute, paths } from "./router";

describe("routes", () => {
  it("reads the screen from the address", () => {
    expect(parseRoute("")).toEqual({ screen: "garage" });
    expect(parseRoute("#/")).toEqual({ screen: "garage" });
    expect(parseRoute("#/car/12")).toEqual({ screen: "car", carId: 12, tab: "summary" });
    expect(parseRoute("#/car/12/mods")).toEqual({ screen: "car", carId: 12, tab: "mods" });
    expect(parseRoute("#/car/12/photos")).toEqual({ screen: "car", carId: 12, tab: "photos" });
    expect(parseRoute("#/settings")).toEqual({ screen: "settings" });
    expect(parseRoute("#/car/abc")).toEqual({ screen: "garage" });
    expect(parseRoute("#/settings/")).toEqual({ screen: "garage" });
    expect(parseRoute("#/car/12/mileage")).toEqual({ screen: "car", carId: 12, tab: "mileage" });
    expect(parseRoute("#/car/12/other")).toEqual({ screen: "garage" });
    // the first tab has one address, the plain one
    expect(parseRoute("#/car/12/summary")).toEqual({ screen: "garage" });
    expect(parseRoute("#/expenses/overview")).toEqual({ screen: "garage" });
    expect(parseRoute("#/expenses")).toEqual({ screen: "expenses", tab: "overview" });
    expect(parseRoute("#/expenses/7")).toEqual({ screen: "expenses", carId: 7, tab: "overview" });
    expect(parseRoute("#/expenses/records")).toEqual({ screen: "expenses", tab: "records" });
    expect(parseRoute("#/expenses/7/recurring")).toEqual({ screen: "expenses", carId: 7, tab: "recurring" });
    expect(parseRoute("#/expenses/x")).toEqual({ screen: "garage" });
    expect(parseRoute("#/expenses/7/x")).toEqual({ screen: "garage" });
    expect(parseRoute("#/expenses/records/7")).toEqual({ screen: "garage" });
  });
  it("builds addresses that read back", () => {
    expect(parseRoute(paths.car(3))).toEqual({ screen: "car", carId: 3, tab: "summary" });
    for (const tab of CAR_TABS) expect(parseRoute(carTabPath(3, tab))).toEqual({ screen: "car", carId: 3, tab });
    expect(parseRoute(paths.settings)).toEqual({ screen: "settings" });
    expect(parseRoute(paths.mileage(4))).toEqual({ screen: "car", carId: 4, tab: "mileage" });
    expect(parseRoute(paths.garage)).toEqual({ screen: "garage" });
    expect(parseRoute(paths.expenses())).toEqual({ screen: "expenses", tab: "overview" });
    expect(parseRoute(paths.expenses(5))).toEqual({ screen: "expenses", carId: 5, tab: "overview" });
    expect(parseRoute(paths.expenses(5, "estimates"))).toEqual({ screen: "expenses", carId: 5, tab: "estimates" });
    expect(parseRoute(paths.expenses(undefined, "records"))).toEqual({ screen: "expenses", tab: "records" });
  });
});
