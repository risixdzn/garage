import { resources } from "@/i18n";
import { LANGUAGES, type AppLanguage } from "@/i18n/languages";
import type { SheetColumn, SheetWords } from "./mod-sheet";

/**
 * The titles and words a spreadsheet may use. Those of `language` come first,
 * because the first is what gets written; the other languages' follow, so a
 * file made with the app in one language still reads with it in another.
 */
export function sheetWords(language: AppLanguage): SheetWords {
  const languages = [language, ...LANGUAGES.filter((other) => other !== language)];
  const texts = languages.map((each) => resources[each].translation);
  const titles = (column: SheetColumn) => texts.flatMap(({ sheet }) => [sheet.columns[column], ...sheet.alsoCalled[column]]);
  const step = (status: keyof SheetWords["statuses"]) =>
    texts.flatMap((text) => [text.status[status].label, ...text.sheet.statusWords[status]]);
  const priority = (level: keyof SheetWords["priorities"]) =>
    texts.flatMap((text) => [text.priority[level].label, ...text.sheet.priorityWords[level]]);
  return {
    columns: {
      name: titles("name"),
      brand: titles("brand"),
      category: titles("category"),
      priority: titles("priority"),
      status: titles("status"),
      planned: titles("planned"),
      bought: titles("bought"),
      installed: titles("installed"),
      estimate: titles("estimate"),
      expenseLabel: titles("expenseLabel"),
      expenseAmount: titles("expenseAmount"),
      link: titles("link"),
      linkLabel: titles("linkLabel"),
      needs: titles("needs"),
      notes: titles("notes"),
    },
    statuses: { planned: step("planned"), bought: step("bought"), installed: step("installed") },
    priorities: { low: priority("low"), medium: priority("medium"), high: priority("high") },
    totals: texts.flatMap((text) => text.sheet.totalWords),
    languages: languages.map((locale, i) => ({ locale, name: texts[i].sheet.columns.name })),
  };
}
