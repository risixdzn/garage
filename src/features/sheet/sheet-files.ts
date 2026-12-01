// Spreadsheet files the app hands out: a car's modifications, and the template to fill in.
import type { TFunction } from "i18next";
import { decimalMark } from "@/domain/money";
import type { Mod } from "@/domain/mod";
import { nameKey } from "@/domain/terms";
import { formatTable } from "@/lib/csv";
import { writeSheet, type SheetRoom, type SheetWords } from "./mod-sheet";

export const CSV_TYPE = "text/csv";

/** The template has room for a few expenses and links, so the way to add more shows. */
const TEMPLATE_ROOM: SheetRoom = { expenses: 3, links: 2 };

/**
 * A table as the text of a CSV file that a spreadsheet set to `locale` opens
 * right: ";" between cells where "," is the decimal mark, and the mark at the
 * start that tells Excel the accents are UTF-8.
 */
export function csvText(table: readonly (readonly string[])[], locale: string): string {
  return "\uFEFF" + formatTable(table, decimalMark(locale) === "," ? ";" : ",");
}

/** A file name from its parts: ("garage", "Projeto Golf") is "garage-projeto-golf.csv". A part with no letter or digit to keep is left out. */
export function csvFileName(...parts: string[]): string {
  const slugs = parts.map((part) =>
    nameKey(part)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
  );
  return slugs.filter(Boolean).join("-") + ".csv";
}

/** A car's modifications as the text of a CSV file, in the app's language. `mods` are all of the car's. */
export function modsText(mods: readonly Mod[], words: SheetWords): string {
  return csvText(writeSheet(mods, mods, words), words.languages[0].locale);
}

/** The text of the template: the titles, and three made-up modifications that show every column in use. */
export function templateText(t: TFunction, words: SheetWords): string {
  const examples = exampleMods(t);
  return csvText(writeSheet(examples, examples, words, TEMPLATE_ROOM), words.languages[0].locale);
}

function exampleMods(t: TFunction): Mod[] {
  const blank = { carId: 0, brand: "", category: "", notes: "", links: [], dependsOn: [], createdAt: 0, updatedAt: 0 };
  return [
    {
      ...blank,
      id: 1,
      name: t("sheet.example.coilovers"),
      brand: "BC Racing",
      category: t("sheet.example.suspension"),
      priority: "high",
      status: "installed",
      dates: { planned: "2026-01-10", bought: "2026-01-20", installed: "2026-02-05" },
      expenses: [
        { label: t("sheet.example.part"), amount: 5400 },
        { label: t("sheet.example.labor"), amount: 600 },
        { label: t("sheet.example.shipping"), amount: 89.9 },
      ],
      estimate: 5500,
      links: [{ url: "https://example.com/coilovers", label: t("sheet.example.shop") }],
      notes: t("sheet.example.coiloversNotes"),
    },
    {
      ...blank,
      id: 2,
      name: t("sheet.example.wheels"),
      brand: "Enkei",
      category: t("sheet.example.wheelsAndTires"),
      priority: "medium",
      status: "bought",
      dates: { bought: "2026-03-15" },
      expenses: [{ label: t("sheet.example.part"), amount: 4000 }],
      notes: t("sheet.example.wheelsNotes"),
      dependsOn: [3],
    },
    {
      ...blank,
      id: 3,
      name: t("sheet.example.tires"),
      category: t("sheet.example.wheelsAndTires"),
      priority: "medium",
      status: "planned",
      dates: {},
      expenses: [],
    },
  ];
}
