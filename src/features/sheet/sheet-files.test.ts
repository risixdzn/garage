import i18n from "i18next";
import { describe, expect, it } from "vitest";
import { namesByKind } from "@/domain/terms";
import { resources } from "@/i18n";
import { LANGUAGES } from "@/i18n/languages";
import { planImport, readSheetText } from "./mod-sheet";
import { csvFileName, csvText, modsText, templateText } from "./sheet-files";
import { sheetWords } from "./sheet-words";

describe("spreadsheet files", () => {
  it("writes CSV the way a spreadsheet in that language opens it, marked as UTF-8", () => {
    const table = [
      ["Peça", "Valor"],
      ["Rodas; 17", "1200,5"],
    ];
    expect(csvText(table, "pt-BR")).toBe('\uFEFFPeça;Valor\r\n"Rodas; 17";1200,5\r\n');
    expect(csvText(table, "en-US")).toBe('\uFEFFPeça,Valor\r\nRodas; 17,"1200,5"\r\n');
  });

  it("exports in the app's language: its titles, its delimiter", () => {
    expect(modsText([], sheetWords("pt-BR")).startsWith("\uFEFFModificação;Marca;")).toBe(true);
    expect(modsText([], sheetWords("en-US")).startsWith("\uFEFFModification,Brand,")).toBe(true);
  });

  it("names files after what they hold, without anything a file name can't have", () => {
    expect(csvFileName("garagem", "Projeto Golf GTI (MK7)")).toBe("garagem-projeto-golf-gti-mk7.csv");
    expect(csvFileName("garage", "São João 🚗")).toBe("garage-sao-joao.csv");
    expect(csvFileName("garage", "🚗")).toBe("garage.csv");
    expect(csvFileName("garagem-modelo")).toBe("garagem-modelo.csv");
  });

  it("hands out a template that the import reads without a problem, in every language", async () => {
    for (const language of LANGUAGES) {
      const translations = i18n.createInstance();
      await translations.init({ resources, lng: language, interpolation: { escapeValue: false } });
      const words = sheetWords(language);
      const text = templateText(translations.t, words);
      expect(text.split("\r\n")[0].split(/[;,]/)).toHaveLength(8 + 3 * 2 + 1 + 2 * 2 + 2); // room for three expenses and two links
      const reading = readSheetText(text, words, namesByKind([]));
      if (!reading.ok) throw new Error(reading.error.key);
      expect(reading.value.problems).toEqual([]);
      expect(reading.value.ignored).toEqual([]);
      expect(reading.value.rows.map((row) => row.draft.status)).toEqual(["installed", "bought", "planned"]);
      expect(reading.value.rows[0].draft.expenses.map((expense) => expense.amount)).toEqual([5400, 600, 89.9]);
      expect(reading.value.rows[0].draft.estimate).toBe(5500);
      // the wheels need the tires, by name
      const plan = planImport(reading.value.rows, []);
      expect(plan.dropped).toEqual([]);
      expect(plan.mods.map((added) => added.needsAdded)).toEqual([[], [2], []]);
    }
  });
});
