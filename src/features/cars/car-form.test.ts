import { describe, expect, it } from "vitest";
import type { Car } from "@/domain/car";
import { carFormValues, cleanYear, toCarDraft } from "./car-form";

const car: Car = {
  id: 7,
  name: "Project Miata",
  make: "Mazda",
  model: "MX-5",
  year: 1994,
  notes: "n",
  engine: "B6ZE",
  fuel: "Flex",
  purchaseDate: "2021-06-15",
  purchasePrice: 35000.5,
  createdAt: 1,
};

describe("car form", () => {
  it("starts empty for a new car", () => {
    const values = carFormValues(undefined, "en-US");
    expect(Object.values(values).every((v) => v === "")).toBe(true);
  });

  it("fills in an existing car and turns it back into the same details", () => {
    const values = carFormValues(car, "pt-BR");
    expect(values).toMatchObject({ name: "Project Miata", year: "1994", engine: "B6ZE", power: "", purchasePrice: "35000,5" });
    const result = toCarDraft(values, "pt-BR", []);
    expect(result.ok && result.value).toEqual({
      name: "Project Miata",
      make: "Mazda",
      model: "MX-5",
      year: 1994,
      notes: "n",
      engine: "B6ZE",
      displacement: undefined,
      power: undefined,
      fuel: "Flex",
      transmission: undefined,
      drivetrain: undefined,
      color: undefined,
      purchaseDate: "2021-06-15",
      purchasePrice: 35000.5,
    });
  });

  it("trims text and leaves empty specs out", () => {
    const values = { ...carFormValues(undefined, "en-US"), make: " Honda ", engine: "  ", year: "" };
    const result = toCarDraft(values, "en-US", []);
    expect(result.ok && result.value).toMatchObject({ name: "", make: "Honda", engine: undefined, year: undefined });
  });

  it("says what to fix, first things first", () => {
    const empty = carFormValues(undefined, "en-US");
    expect(toCarDraft(empty, "en-US", [])).toEqual({ ok: false, error: { key: "carForm.errors.needName" } });
    expect(toCarDraft({ ...empty, model: "Civic", purchasePrice: "abc", purchaseDate: "0002-01-01" }, "en-US", [])).toEqual({
      ok: false,
      error: { key: "carForm.errors.badPrice", values: { typed: "abc" } },
    });
    expect(toCarDraft({ ...empty, model: "Civic", purchaseDate: "0002-01-01" }, "en-US", [])).toEqual({
      ok: false,
      error: { key: "carForm.errors.badDate" },
    });
  });

  it("writes a make that is already saved the way it was saved", () => {
    const values = { ...carFormValues(undefined, "en-US"), make: " volks  wagen", model: "Golf" };
    const known = toCarDraft(values, "en-US", ["Mazda", "Volks Wagen"]);
    expect(known.ok && known.value.make).toBe("Volks Wagen");
    const fresh = toCarDraft(values, "en-US", ["Mazda"]);
    expect(fresh.ok && fresh.value.make).toBe("volks wagen");
  });

  it("keeps only digits in the year", () => {
    expect(cleanYear("19a94x5")).toBe("1994");
  });
});
