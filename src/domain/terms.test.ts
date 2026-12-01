import { describe, expect, it } from "vitest";
import {
  cleanName,
  knownName,
  nameKey,
  namesByKind,
  recentFirst,
  sameName,
  spelledAs,
  suggest,
  termsOfCar,
  termsOfMod,
  toTerms,
  togglePick,
  uniqueNames,
  type Term,
} from "./terms";

const term = (id: number, kind: Term["kind"], name: string, usedAt: number): Term => ({ id, kind, name, key: nameKey(name), usedAt });

describe("remembered names", () => {
  it("treats spellings that differ only in capitals, accents or spacing as one name", () => {
    expect(cleanName("  BC   Racing ")).toBe("BC Racing");
    expect(nameKey(" Suspensão ")).toBe("suspensao");
    expect(sameName("bc  racing", "BC Racing")).toBe(true);
    expect(sameName("Escapamento", "Escape")).toBe(false);
    expect(sameName("3·D", "3D")).toBe(false); // only accents are dropped, not punctuation
    expect(uniqueNames(["Peça", "peca", "", "  ", "Frete", "PEÇA"])).toEqual(["Peça", "Frete"]);
  });

  it("writes a typed name the way the list already spells it; a new one is only tidied", () => {
    const names = ["Suspensão", "BC Racing"];
    expect(knownName(names, " suspensao")).toBe("Suspensão");
    expect(knownName(names, "Freios")).toBeUndefined();
    expect(knownName(names, "")).toBeUndefined();
    expect(spelledAs(names, "bc  racing")).toBe("BC Racing");
    expect(spelledAs(names, "  Rodas  e pneus ")).toBe("Rodas e pneus");
    expect(spelledAs(names, " ")).toBe("");
  });

  it("offers the names that contain what is typed, those starting with it first", () => {
    const names = ["Eibach", "Bilstein", "BC Racing", "Sparco", "bilstein"];
    expect(suggest(names, "")).toEqual(["Eibach", "Bilstein", "BC Racing", "Sparco"]);
    expect(suggest(names, "b")).toEqual(["Bilstein", "BC Racing", "Eibach"]);
    expect(suggest(names, "RAC")).toEqual(["BC Racing"]);
    expect(suggest(names, "zz")).toEqual([]);
    expect(suggest(names, "", 2)).toEqual(["Eibach", "Bilstein"]);
  });

  it("offers the other names again once one is in the field in full", () => {
    const names = ["Bilstein", "BC Racing", "Eibach", "Sparco"];
    expect(suggest(names, "eibach")).toEqual(names);
    expect(suggest(names, " bc  racing ")).toEqual(names);
    // the one in the field is always among them, even when the list is cut short
    expect(suggest(names, "Sparco", 2)).toEqual(["Bilstein", "Sparco"]);
  });

  it("a tap picks a suggestion, a second tap on it clears the field", () => {
    expect(togglePick("", "RWD")).toBe("RWD");
    expect(togglePick(" rwd ", "RWD")).toBe("");
    expect(togglePick("FWD", "RWD")).toBe("RWD");
    expect(togglePick("suspensao", "Suspensão")).toBe("");
  });

  it("orders by most recent use and splits the names by list", () => {
    const terms = [
      term(1, "brand", "Enkei", 10),
      term(2, "make", "Mazda", 30),
      term(3, "brand", "Pirelli", 30),
      term(4, "brand", "Eibach", 20),
    ];
    expect(recentFirst(terms).map((t) => t.id)).toEqual([2, 3, 4, 1]);
    expect(terms.map((t) => t.id)).toEqual([1, 2, 3, 4]); // the list given is left alone
    expect(namesByKind(recentFirst(terms))).toEqual({
      brand: ["Pirelli", "Eibach", "Enkei"],
      category: [],
      expenseLabel: [],
      linkLabel: [],
      make: ["Mazda"],
    });
  });

  it("collects the names of a modification and of a car, and stores each once per list", () => {
    const entries = [
      ...termsOfCar({ make: "Mazda" }),
      ...termsOfMod({
        brand: " BC  Racing",
        category: "",
        expenses: [
          { label: "Part", amount: 1 },
          { label: "part", amount: 2 },
          { label: "", amount: 3 },
        ],
        links: [{ url: "https://a.example", label: "Part" }],
      }),
    ];
    expect(toTerms(entries, 7)).toEqual([
      { kind: "make", name: "Mazda", key: "mazda", usedAt: 7 },
      { kind: "brand", name: "BC Racing", key: "bc racing", usedAt: 7 },
      { kind: "expenseLabel", name: "Part", key: "part", usedAt: 7 }, // the first spelling stays
      { kind: "linkLabel", name: "Part", key: "part", usedAt: 7 }, // the same name on another list is kept apart
    ]);
  });
});
