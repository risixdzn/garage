import { describe, expect, it } from "vitest";
import { dayAsTyped, dayOf, dayOrderOf, formatDay, guessDayOrder, isDay, parseDay } from "./dates";

describe("dates", () => {
  it("uses local calendar days", () => {
    expect(dayOf(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(isDay("2026-02-30")).toBe(true); // JS rolls it over; the date picker never produces it
    expect(isDay("")).toBe(false);
    expect(isDay("nope")).toBe(false);
    expect(isDay("0002-11-05")).toBe(false);
    expect(formatDay("2020-03-09", "en-GB")).toBe("9 Mar 2020");
  });

  it("knows which of day and month a language writes first", () => {
    expect(dayOrderOf("pt-BR")).toBe("dayFirst");
    expect(dayOrderOf("en-US")).toBe("monthFirst");
  });

  it("reads dates typed by hand or written by a spreadsheet", () => {
    expect(parseDay("15/03/2026", "dayFirst")).toBe("2026-03-15");
    expect(parseDay("03/15/2026", "monthFirst")).toBe("2026-03-15");
    expect(parseDay(" 5/3/2026 ", "dayFirst")).toBe("2026-03-05");
    expect(parseDay("5/3/2026", "monthFirst")).toBe("2026-05-03");
    expect(parseDay("15.03.2026", "dayFirst")).toBe("2026-03-15");
    expect(parseDay("15-03-26", "dayFirst", 2026)).toBe("2026-03-15");
    expect(parseDay("15/03/98", "dayFirst", 2026)).toBe("1998-03-15");
    // two digits: the nearest year that ends so, fifty years either way
    expect(parseDay("1/1/75", "dayFirst", 2026)).toBe("2075-01-01");
    expect(parseDay("1/1/76", "dayFirst", 2026)).toBe("1976-01-01");
    expect(parseDay("1/1/77", "dayFirst", 2026)).toBe("1977-01-01");
    expect(parseDay("1/1/48", "dayFirst", 2099)).toBe("2148-01-01"); // and forward across a century
    expect(parseDay("1/1/49", "dayFirst", 2099)).toBe("2049-01-01");
    expect(parseDay("3/15/2026 10:30:00 PM", "monthFirst")).toBe("2026-03-15");
    expect(parseDay("15/03/2026 00:00", "dayFirst")).toBe("2026-03-15");
    // the year first is the same in any language
    expect(parseDay("2026-03-15", "monthFirst")).toBe("2026-03-15");
    expect(parseDay("2026/3/5", "dayFirst")).toBe("2026-03-05");
    expect(parseDay("2026-03-15T10:30:00Z", "dayFirst")).toBe("2026-03-15");
  });

  it("refuses what is not a date", () => {
    expect(parseDay("", "dayFirst")).toBeUndefined();
    expect(parseDay("soon", "dayFirst")).toBeUndefined();
    expect(parseDay("15/03", "dayFirst")).toBeUndefined();
    expect(parseDay("31/02/2026", "dayFirst")).toBeUndefined(); // no such day
    expect(parseDay("15/03/2026", "monthFirst")).toBeUndefined(); // no month 15
    expect(parseDay("45000", "dayFirst")).toBeUndefined(); // a spreadsheet's day count, not a date
    expect(parseDay("01/01/1850", "dayFirst")).toBeUndefined();
  });

  it("tells the order of a column of dates from the ones that can only be read one way", () => {
    expect(guessDayOrder(["01/02/2026", "15/03/2026"], "monthFirst")).toBe("dayFirst");
    expect(guessDayOrder(["01/02/2026", "03/15/2026"], "dayFirst")).toBe("monthFirst");
    expect(guessDayOrder(["01/02/2026", "", "2026-03-15"], "dayFirst")).toBe("dayFirst"); // nothing settles it
    expect(guessDayOrder(["15/03/2026", "03/15/2026"], "monthFirst")).toBe("monthFirst"); // they disagree
    expect(guessDayOrder([], "dayFirst")).toBe("dayFirst");
    expect(guessDayOrder(["99/01/2026", "01/02/2026"], "monthFirst")).toBe("monthFirst"); // 99 is no day either
  });

  it("writes a day with numbers, in either order", () => {
    expect(dayAsTyped("2026-03-15", "dayFirst")).toBe("15/03/2026");
    expect(dayAsTyped("2026-03-15", "monthFirst")).toBe("03/15/2026");
    expect(parseDay(dayAsTyped("2026-03-05", "monthFirst"), "monthFirst")).toBe("2026-03-05");
  });
});
