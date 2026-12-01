import { describe, expect, it } from "vitest";
import { carSubtitle, carTitle } from "./car";

describe("car names", () => {
  it("uses the nickname as title, with year, make and model under it", () => {
    const car = { name: "Project Miata", year: 1994, make: "Mazda", model: "MX-5" };
    expect(carTitle(car)).toBe("Project Miata");
    expect(carSubtitle(car)).toBe("1994 Mazda MX-5");
  });
  it("without a nickname, year, make and model are the title", () => {
    const car = { name: "", year: undefined, make: "Honda", model: "Civic" };
    expect(carTitle(car)).toBe("Honda Civic");
    expect(carSubtitle(car)).toBe("");
  });
});
