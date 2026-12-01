import { describe, expect, it } from "vitest";
import type { Car } from "@/domain/car";
import { specRows } from "./car-specs";

const base: Car = { id: 1, name: "x", make: "", model: "", notes: "", createdAt: 0 };

describe("car specs", () => {
  it("lists only what is filled in, in a fixed order", () => {
    const car: Car = { ...base, color: "Red", engine: "B6ZE", fuel: "", purchasePrice: 0, purchaseDate: "2021-06-15" };
    expect(specRows(car, "USD", "en-US")).toEqual([
      { spec: "engine", value: "B6ZE" },
      { spec: "color", value: "Red" },
      { spec: "purchased", value: "Jun 15, 2021" },
      { spec: "paid", value: "$0.00" },
    ]);
    expect(
      specRows(car, "BRL", "pt-BR")
        .slice(2)
        .map((row) => row.value.replace(/\s/g, " ")),
    ).toEqual(["15 de jun. de 2021", "R$ 0,00"]);
  });
  it("is empty when nothing is filled in", () => {
    expect(specRows(base, "USD", "en-US")).toEqual([]);
  });
});
