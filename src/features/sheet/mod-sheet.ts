// Modifications as a spreadsheet: one row each under a row of column titles.
// Reading such a table into modifications, with what is wrong said row by
// row, and writing modifications out in the same layout. No React, no
// storage, and no words of its own: titles and words come in as `SheetWords`.
import type { ModToAdd } from "@/data/mods";
import { dayAsTyped, dayOrderOf, guessDayOrder, parseDay, type DayOrder } from "@/domain/dates";
import { allNeeds, needsOf } from "@/domain/dependencies";
import { normalizeUrl } from "@/domain/links";
import { amountToInput, parseAmount } from "@/domain/money";
import {
  MOD_STATUSES,
  type Expense,
  type Mod,
  type ModDraft,
  type ModLink,
  type ModPriority,
  type ModStatus,
  type StepDates,
} from "@/domain/mod";
import { cleanName, nameKey, type ModNames } from "@/domain/terms";
import { reached } from "@/domain/timeline";
import { problem, type Problem } from "@/i18n/problem";
import { DELIMITERS, detectDelimiter, parseTable } from "@/lib/csv";
import { fail, ok, type Result } from "@/lib/result";

/** Columns a row has once. The three dates are named after the step they belong to. */
const SINGLE_COLUMNS = ["name", "brand", "category", "priority", "status", ...MOD_STATUSES, "estimate", "needs", "notes"] as const;
/** Columns that come in numbered sets: "Expense 1", "Amount 1", "Expense 2"… */
const REPEATED_COLUMNS = ["expenseLabel", "expenseAmount", "link", "linkLabel"] as const;
export const SHEET_COLUMNS = [...SINGLE_COLUMNS, ...REPEATED_COLUMNS] as const;
export type SheetColumn = (typeof SHEET_COLUMNS)[number];
type RepeatedColumn = (typeof REPEATED_COLUMNS)[number];

/** What is written between the names in the "Needs" cell, and what else may separate them in a sheet made by hand. */
const NEEDS_SEPARATOR = ";";
const NEEDS_SEPARATORS = /[;|\n]/;

/** How many rows down from the first one with anything in it the titles are looked for: sheets often have a heading above them. */
const TITLES_WITHIN = 10;

/** The day shown as an example of how to write a date. */
const EXAMPLE_DAY = "2026-03-15";

/** Zero the way a spreadsheet's accounting format shows it: a dash, with or without the currency ("R$ -"). */
const DASH_FOR_ZERO = /^(?:[A-Za-z]{0,3}\$|[$€£¥])?\s*[-–—]$/;

/**
 * What an amount cell may hold: a number with its marks, and the currency as
 * a symbol or a code before or after it ("R$ 1.250,00", "1250 BRL"). Anything
 * else that happens to have a number in it is a note, not money: "3x",
 * "ver 2 lojas", a spreadsheet's "#DIV/0!", a negative in brackets.
 */
const AMOUNT_CELL = /^(?:[A-Z]{0,3}\$|[A-Z]{3}|[€£¥])?\s*\d[\d.,\s'’]*(?:[A-Z]{0,3}\$|[A-Z]{3}|[€£¥])?$/;

/** The titles and words a sheet may use, in every language the app has. The first of each list is the one written. */
export interface SheetWords {
  columns: Record<SheetColumn, string[]>;
  statuses: Record<ModStatus, string[]>;
  priorities: Record<ModPriority, string[]>;
  /** What the row that adds up a sheet is called ("Total", "Subtotal"): such a row is not a modification. */
  totals: string[];
  /**
   * Each language with its own title for the name column, the app's language
   * first. What the app writes follows the first; a sheet whose name column
   * has another language's title was written by the app in that language,
   * and its dates and numbers are read that way.
   */
  languages: { locale: string; name: string }[];
}

/** A modification read from a row. `line` is the row's number in the spreadsheet. */
export interface SheetRow {
  line: number;
  draft: ModDraft;
  /** Names of the modifications it needs, as typed. */
  needs: string[];
}

export interface SheetProblem {
  line: number;
  problem: Problem;
}

export interface SheetReading {
  rows: SheetRow[];
  /** Rows that could not be read; each is left out. */
  problems: SheetProblem[];
  /** Titles of columns that are left alone: not part of the layout, or there a second time. */
  ignored: string[];
  /** The letters (A, B… as a spreadsheet has them) of columns that have text but no title, left alone too. */
  untitled: string[];
}

/** How many sets of expense and link columns to write at least. */
export interface SheetRoom {
  expenses: number;
  links: number;
}

/** Where each column of the layout is in a table, from its row of titles. */
interface Layout {
  /** How many cells the row of titles has. */
  width: number;
  /** The position of a column, by `place()`. */
  at: Map<string, number>;
  /** The title each column has in this table, by `place()`, for saying where a problem is. */
  titles: Map<string, string>;
  /** The numbers of the expense and link sets the table has, in order. */
  sets: Record<"expenses" | "links", number[]>;
  ignored: string[];
}

const place = (column: SheetColumn, n = 1) => column + ":" + n;
const isRepeated = (column: SheetColumn): column is RepeatedColumn => REPEATED_COLUMNS.some((repeated) => repeated === column);
const isBlank = (row: readonly string[]) => row.every((cell) => !cell.trim());

/** The word a sheet written by the app uses for each step or priority, as a list to choose from: "Low, Medium, High". */
export function choicesOf(words: Record<string, string[]>): string {
  return Object.values(words)
    .map((same) => same[0])
    .join(", ");
}

/**
 * The modifications in a table: one row near the top has the titles, every
 * row after it with anything in it is a modification. Fails when the table as
 * a whole cannot be used; rows with a problem are listed and left out. Names
 * already on the lists in `names`, or used in a row above, are spelled that way.
 */
export function readSheet(table: readonly (readonly string[])[], words: SheetWords, names: ModNames): Result<SheetReading, Problem> {
  const first = table.findIndex((row) => !isBlank(row));
  if (first < 0) return fail(problem("sheet.problems.empty"));
  const titlesAt = findTitles(table, first, words);
  const layout = readTitles(table[titlesAt], words);
  if (layout.at.size === 0) return fail(problem("sheet.problems.noTitles", { column: words.columns.name[0] }));
  if (!layout.at.has(place("name"))) return fail(problem("sheet.problems.noNameColumn", { column: words.columns.name[0] }));

  const read = (row: readonly string[], column: SheetColumn, n = 1): string => {
    const at = layout.at.get(place(column, n));
    return at === undefined || at >= row.length ? "" : row[at].trim();
  };
  // the titles again further down are two sheets pasted one after the other, not a modification
  const titles = table[titlesAt].map((title) => title.trim()).join("\n");
  const isData = (row: readonly string[]) => !isBlank(row) && row.map((cell) => cell.trim()).join("\n") !== titles;
  const lines = table.map((row, i) => ({ row, line: i + 1 })).filter(({ row, line }) => line > titlesAt + 1 && isData(row));
  if (lines.length === 0) return fail(problem("sheet.problems.noRows"));

  const locale = localeOf(layout, words);
  const typedDates = lines.flatMap(({ row }) => MOD_STATUSES.map((step) => read(row, step)));
  const context: RowContext = {
    layout,
    words,
    locale,
    dayOrder: guessDayOrder(typedDates, dayOrderOf(locale)),
    spell: spellerFor(names),
  };
  const hasText = (at: number) => lines.some(({ row }) => at < row.length && row[at].trim());
  const untitled = table[titlesAt].flatMap((title, at) => (!title.trim() && hasText(at) ? [columnLetter(at)] : []));
  const reading: SheetReading = { rows: [], problems: [], ignored: layout.ignored, untitled };
  for (const { row, line } of lines) {
    // text past the last title belongs to no column: most likely a "," or ";" in a name split the row
    const result = isBlank(row.slice(layout.width))
      ? readRow((column, n) => read(row, column, n), context)
      : fail(problem("sheet.problems.extraCells"));
    if (result.ok) reading.rows.push({ line, ...result.value });
    else reading.problems.push({ line, problem: result.error });
  }
  return ok(reading);
}

/**
 * The modifications in the text of a sheet: a CSV file, or cells pasted from
 * a spreadsheet. What separates its cells is settled by the titles: of the
 * ways to split the text, the one whose row of titles has the most the app
 * knows, and the usual guess when that doesn't tell. (A sheet's name alone on
 * the first line, or a comma in most names of a single column, misleads any
 * rule that only counts characters.)
 */
export function readSheetText(text: string, words: SheetWords, names: ModNames): Result<SheetReading, Problem> {
  const guess = detectDelimiter(text);
  const ways = [guess, ...DELIMITERS.filter((delimiter) => delimiter !== guess)].map((delimiter) => {
    const table = parseTable(text, delimiter);
    return { table, known: knownTitles(table, words) };
  });
  const best = ways.reduce((a, b) => (b.known > a.known ? b : a));
  return readSheet(best.table, words, names);
}

/** How many titles the app knows in the row of a table that has the most of them. */
function knownTitles(table: readonly (readonly string[])[], words: SheetWords): number {
  const first = table.findIndex((row) => !isBlank(row));
  return first < 0 ? 0 : readTitles(table[findTitles(table, first, words)], words).at.size;
}

/** Writes a name of some list the way it should be saved. */
type Spell = (list: keyof ModNames, typed: string) => string;

/**
 * Spells names the way `names` has them, and a name that is new the way the
 * sheet first writes it: "zeta parts", "Zeta Parts" and "ZETA PARTS" down a
 * column are one brand, saved one way.
 */
function spellerFor(names: ModNames): Spell {
  const byKey = (list: readonly string[]) => new Map([...list].reverse().map((name) => [nameKey(name), name]));
  const known: Record<keyof ModNames, Map<string, string>> = {
    brand: byKey(names.brand),
    category: byKey(names.category),
    expenseLabel: byKey(names.expenseLabel),
    linkLabel: byKey(names.linkLabel),
  };
  return (list, typed) => {
    const key = nameKey(typed);
    const spelling = known[list].get(key) || cleanName(typed);
    if (key) known[list].set(key, spelling);
    return spelling;
  };
}

/** Row numbers as a spreadsheet user reads them: runs as ranges, "2–5, 9, 11–12". */
export function lineRanges(lines: readonly number[]): string {
  const ranges: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const start = lines[i];
    while (i + 1 < lines.length && lines[i + 1] === lines[i] + 1) i++;
    ranges.push(lines[i] === start ? String(start) : start + "–" + lines[i]);
  }
  return ranges.join(", ");
}

/**
 * The problems with the rows that share each one, in the order the problems
 * first come up: a word used in fifty rows is one thing to fix, not fifty.
 */
export function groupProblems(problems: readonly SheetProblem[]): { lines: number[]; problem: Problem }[] {
  const groups = new Map<string, { lines: number[]; problem: Problem }>();
  for (const { line, problem: why } of problems) {
    const same = JSON.stringify(why);
    const group = groups.get(same);
    if (!group) groups.set(same, { lines: [line], problem: why });
    else if (group.lines[group.lines.length - 1] !== line) group.lines.push(line); // a row can have the same thing wrong twice
  }
  return [...groups.values()];
}

/**
 * Which row has the titles. Titles sit above the data, so it is the first of
 * the top rows that has the name column and is a row of titles by its looks:
 * more than one cell filled in (a heading above the table may happen to read
 * "Item"), no number or date (a modification may be a "Part" that is
 * "Installed", but it has a price), and more titles the app knows than any
 * row above it (or that row is the titles, under a name the app doesn't
 * know). A sheet of one column has only the first of these to go by.
 * Without such a row, the one with the most known titles, so that it is the
 * one the failure is about.
 */
function findTitles(table: readonly (readonly string[])[], first: number, words: SheetWords): number {
  const top = table.slice(0, first + TITLES_WITHIN).map((row, at) => ({ row, at, known: readTitles(row, words).at }));
  const filled = (row: readonly string[]) => row.filter((cell) => cell.trim()).length;
  // a lone cell above is a heading, not the titles of a wider table: it doesn't count
  const mostAbove = (at: number) => Math.max(0, ...top.slice(0, at).map((above) => (filled(above.row) > 1 ? above.known.size : 0)));
  const named = top.filter(({ row, at, known }) => known.has(place("name")) && !row.some(isNumberOrDate) && known.size > mostAbove(at));
  const titled = named.find(({ row }) => filled(row) > 1);
  if (titled) return titled.at;
  if (named.length > 0) return named[0].at;
  return top.reduce((best, each) => (each.known.size > best.known.size ? each : best), top[first]).at;
}

/** Whether a cell holds an amount, a year, a date: digits with no word beside them but the currency's. */
function isNumberOrDate(cell: string): boolean {
  return /\d/.test(cell) && !/\p{L}/u.test(cell.replace(/[A-Za-z]{0,3}\$/g, ""));
}

function readTitles(titles: readonly string[], words: SheetWords): Layout {
  const layout: Layout = {
    width: titles.length,
    at: new Map(),
    titles: new Map(),
    sets: { expenses: [], links: [] },
    ignored: [],
  };
  titles.forEach((title, at) => {
    const found = columnOf(title, words);
    // a title that is not known, or that is there twice, is a column left alone
    if (!found || layout.at.has(place(found.column, found.n))) {
      if (title.trim()) layout.ignored.push(title.trim());
      return;
    }
    layout.at.set(place(found.column, found.n), at);
    layout.titles.set(place(found.column, found.n), title.trim());
    if (isRepeated(found.column)) {
      const sets = found.column === "link" || found.column === "linkLabel" ? layout.sets.links : layout.sets.expenses;
      if (!sets.includes(found.n)) sets.push(found.n);
    }
  });
  layout.sets.expenses.sort((a, b) => a - b);
  layout.sets.links.sort((a, b) => a - b);
  return layout;
}

/** A title or a word as it is compared, without what people hang on it: "Valor (R$)" is "valor", "Obs." is "obs", "Total:" is "total". */
function plainKey(text: string): string {
  return nameKey(text.replace(/\([^)]*\)/g, " ").replace(/[.:]+\s*$/, ""));
}

/** Which column a title stands for: one of its names in any language, with a number after it for the numbered ones ("Amount 2"; none means 1). */
function columnOf(title: string, words: SheetWords): { column: SheetColumn; n: number } | undefined {
  const key = plainKey(title);
  const numbered = /^(.*\D)\s*(\d+)$/.exec(key);
  for (const column of SHEET_COLUMNS) {
    const keys = words.columns[column].map(nameKey);
    if (keys.includes(key)) return { column, n: 1 };
    if (numbered && isRepeated(column) && keys.includes(numbered[1].trim())) return { column, n: Number(numbered[2]) };
  }
  return undefined;
}

/**
 * The language whose dates and numbers a sheet has. Titles alone don't say
 * (people title columns in one language and type numbers in another), except
 * for a sheet the app itself wrote: its name column has that language's own
 * title. Anything else is read the way the app's language writes.
 */
function localeOf(layout: Layout, words: SheetWords): string {
  const key = nameKey(titleOf(layout, "name"));
  const written = words.languages.find((language) => nameKey(language.name) === key);
  return written ? written.locale : words.languages[0].locale;
}

/** A column's letter as spreadsheets show it: A, B… Z, AA, AB… */
function columnLetter(at: number): string {
  const letter = String.fromCharCode(65 + (at % 26));
  return at < 26 ? letter : columnLetter(Math.floor(at / 26) - 1) + letter;
}

interface RowContext {
  layout: Layout;
  words: SheetWords;
  spell: Spell;
  locale: string;
  dayOrder: DayOrder;
}

type ReadCell = (column: SheetColumn, n?: number) => string;

function readRow(read: ReadCell, context: RowContext): Result<Pick<SheetRow, "draft" | "needs">, Problem> {
  const { layout, words, spell } = context;
  const name = cleanName(read("name"));
  if (!name) return fail(problem("sheet.problems.needName", { column: titleOf(layout, "name") }));
  if (words.totals.some((total) => nameKey(total) === plainKey(name))) return fail(problem("sheet.problems.totalRow", { name }));

  const priority = readWord(read("priority"), words.priorities, "medium", "sheet.problems.badPriority");
  if (!priority.ok) return priority;
  const dates = readDates(read, context);
  if (!dates.ok) return dates;
  const status = readWord(read("status"), words.statuses, furthestStep(dates.value), "sheet.problems.badStatus");
  if (!status.ok) return status;
  // a date for a step the modification has not reached: the sheet says two things, and only its owner knows which is right
  const ahead = MOD_STATUSES.find((step) => dates.value[step] && !reached(step, status.value));
  if (ahead) return fail(problem("sheet.problems.dateAhead", { step: read("status"), column: titleOf(layout, ahead) }));
  const expenses = readExpenses(read, context);
  if (!expenses.ok) return expenses;
  const estimate = readEstimate(read, status.value, context);
  if (!estimate.ok) return estimate;
  const links = readLinks(read, context);
  if (!links.ok) return links;

  return ok({
    draft: {
      name,
      brand: spell("brand", read("brand")),
      category: spell("category", read("category")),
      priority: priority.value,
      status: status.value,
      dates: dates.value,
      expenses: expenses.value,
      estimate: estimate.value,
      notes: read("notes"),
      links: links.value,
      dependsOn: [],
    },
    needs: read("needs").split(NEEDS_SEPARATORS).map(cleanName).filter(Boolean),
  });
}

/** The step or priority a word stands for, in any language; `whenEmpty` for an empty cell. */
function readWord<T extends string>(
  typed: string,
  words: Record<T, string[]>,
  whenEmpty: T,
  badWord: "sheet.problems.badPriority" | "sheet.problems.badStatus",
): Result<T, Problem> {
  if (!typed) return ok(whenEmpty);
  const key = nameKey(typed);
  for (const word in words) {
    if (words[word].some((same) => nameKey(same) === key)) return ok(word);
  }
  return fail(problem(badWord, { typed, choices: choicesOf(words) }));
}

function readDates(read: ReadCell, { layout, dayOrder }: RowContext): Result<StepDates, Problem> {
  const dates: StepDates = {};
  for (const step of MOD_STATUSES) {
    const typed = read(step);
    if (!typed) continue;
    const day = parseDay(typed, dayOrder);
    if (!day)
      return fail(problem("sheet.problems.badDate", { typed, column: titleOf(layout, step), example: dayAsTyped(EXAMPLE_DAY, dayOrder) }));
    dates[step] = day;
  }
  return ok(dates);
}

/** Without a word for the step, the dates tell: the last step that has one. */
function furthestStep(dates: StepDates): ModStatus {
  return [...MOD_STATUSES].reverse().find((step) => dates[step]) || "planned";
}

function readExpenses(read: ReadCell, { layout, locale, spell }: RowContext): Result<Expense[], Problem> {
  const expenses: Expense[] = [];
  for (const n of layout.sets.expenses) {
    const label = spell("expenseLabel", read("expenseLabel", n));
    const typed = read("expenseAmount", n);
    if (!typed) {
      if (label) return fail(problem("sheet.problems.needAmount", { label }));
      continue;
    }
    if (DASH_FOR_ZERO.test(typed) && !label) continue; // the dash of an empty accounting cell: nothing spent, nothing said
    const amount = readAmount(typed, locale);
    if (amount === undefined) return fail(problem("sheet.problems.badAmount", { typed, column: titleOf(layout, "expenseAmount", n) }));
    expenses.push({ label, amount });
  }
  return ok(expenses);
}

/**
 * What it was expected to cost; zero is none. A planned row has none whatever
 * the cell says: an estimate is what a plan's price becomes once it is bought.
 */
function readEstimate(read: ReadCell, status: ModStatus, { layout, locale }: RowContext): Result<number | undefined, Problem> {
  const typed = read("estimate");
  if (status === "planned" || !typed) return ok(undefined);
  const amount = readAmount(typed, locale);
  if (amount === undefined) return fail(problem("sheet.problems.badAmount", { typed, column: titleOf(layout, "estimate") }));
  return ok(amount > 0 ? amount : undefined);
}

/** The amount in a cell; undefined when what is there is not an amount. */
function readAmount(typed: string, locale: string): number | undefined {
  if (DASH_FOR_ZERO.test(typed)) return 0;
  return AMOUNT_CELL.test(typed) ? parseAmount(typed, locale) : undefined;
}

function readLinks(read: ReadCell, { layout, spell }: RowContext): Result<ModLink[], Problem> {
  const links: ModLink[] = [];
  for (const n of layout.sets.links) {
    const typed = read("link", n);
    if (!typed) continue;
    const url = normalizeUrl(typed);
    if (!url) return fail(problem("sheet.problems.badLink", { typed }));
    links.push({ url, label: spell("linkLabel", read("linkLabel", n)) });
  }
  return ok(links);
}

function titleOf(layout: Layout, column: SheetColumn, n = 1): string {
  return layout.titles.get(place(column, n)) || "";
}

/** What importing a sheet into a car will do. */
export interface ImportPlan {
  /** The modifications to add, in the order of the sheet. */
  mods: ModToAdd[];
  /** Rows left out because the car already has a modification by that name. */
  existing: SheetRow[];
  /** Needs that are left out, each with why; the modification itself is added (or was there already). */
  dropped: SheetProblem[];
}

/**
 * Fits the rows of a sheet to a car. A row named like a modification the car
 * already has is left out, so the same sheet can be imported again after
 * fixing a row; what such a row needs and the car's modification doesn't is
 * said, not added: importing never changes what is on the car. Each need of
 * a new row is found by name, among the new rows or on the car; one that is
 * nowhere, or that would close a loop, is dropped.
 */
export function planImport(rows: readonly SheetRow[], carMods: readonly Mod[]): ImportPlan {
  const onCar = new Map(carMods.map((mod) => [nameKey(mod.name), mod]));
  const fresh: SheetRow[] = [];
  const existing: { row: SheetRow; mod: Mod }[] = [];
  for (const row of rows) {
    const mod = onCar.get(nameKey(row.draft.name));
    if (mod) existing.push({ row, mod });
    else fresh.push(row);
  }
  const dropped: SheetProblem[] = [];

  // the rows as modifications with ids of their own (below zero), to look for loops as needs are added
  const added = fresh.map((row, i): Mod => ({ ...row.draft, id: -1 - i, carId: 0, createdAt: 0, updatedAt: 0 }));
  const all = [...added, ...carMods];
  // by name: the car's modification, or the first new row of that name
  const byName = new Map([...all].reverse().map((mod) => [nameKey(mod.name), mod]));
  fresh.forEach((row, i) => {
    const mod = added[i];
    for (const name of row.needs) {
      const needed = byName.get(nameKey(name));
      if (!needed || needed === mod) dropped.push({ line: row.line, problem: problem("sheet.problems.needNotFound", { name }) });
      else if (allNeeds(needed, all).includes(mod)) dropped.push({ line: row.line, problem: problem("sheet.problems.needLoop", { name }) });
      else if (!mod.dependsOn.includes(needed.id)) mod.dependsOn = [...mod.dependsOn, needed.id];
    }
  });
  for (const { row, mod } of existing) {
    const has = new Set(needsOf(mod, carMods).map((needed) => nameKey(needed.name)));
    for (const name of row.needs) {
      if (has.has(nameKey(name))) continue;
      const missing = byName.has(nameKey(name)) ? "sheet.problems.needOfExisting" : "sheet.problems.needNotFound";
      dropped.push({ line: row.line, problem: problem(missing, { name }) });
    }
  }
  dropped.sort((a, b) => a.line - b.line);
  const mods = fresh.map((row, i) => ({
    draft: { ...row.draft, dependsOn: added[i].dependsOn.filter((id) => id > 0) },
    needsAdded: added[i].dependsOn.filter((id) => id < 0).map((id) => -1 - id),
  }));
  return { mods, existing: existing.map(({ row }) => row), dropped };
}

/** The row of titles of a sheet with so many sets of expense and link columns, in the app's language. */
function titleRow(words: SheetWords, expenseSets: number, linkSets: number): string[] {
  const title = (column: SheetColumn) => words.columns[column][0];
  const numbers = (count: number) => Array.from({ length: count }, (_, i) => i + 1);
  return [
    ...SINGLE_COLUMNS.filter((column) => column !== "estimate" && column !== "needs" && column !== "notes").map(title),
    ...numbers(expenseSets).flatMap((n) => [`${title("expenseLabel")} ${n}`, `${title("expenseAmount")} ${n}`]),
    title("estimate"),
    ...numbers(linkSets).flatMap((n) => [`${title("link")} ${n}`, `${title("linkLabel")} ${n}`]),
    title("needs"),
    title("notes"),
  ];
}

/** The cells of `count` sets of two columns: the pairs there are, then empty cells for the rest. */
function inSets(pairs: string[][], count: number): string[] {
  return Array.from({ length: count }, (_, i) => (i < pairs.length ? pairs[i] : ["", ""])).flat();
}

/**
 * Modifications as a table in the layout `readSheet` reads: a row of titles,
 * then a row each. `carMods` are all of the car's, to name what each one
 * needs. Titles, words, dates and amounts are the app's language's.
 */
export function writeSheet(
  mods: readonly Mod[],
  carMods: readonly Mod[],
  words: SheetWords,
  room: SheetRoom = { expenses: 1, links: 1 },
): string[][] {
  const expenseSets = Math.max(room.expenses, ...mods.map((mod) => mod.expenses.length));
  const linkSets = Math.max(room.links, ...mods.map((mod) => mod.links.length));
  const { locale } = words.languages[0];
  const dayOrder = dayOrderOf(locale);
  const rows = mods.map((mod) => [
    mod.name,
    mod.brand,
    mod.category,
    words.priorities[mod.priority][0],
    words.statuses[mod.status][0],
    ...MOD_STATUSES.map((step) => {
      const day = mod.dates[step];
      return day ? dayAsTyped(day, dayOrder) : "";
    }),
    ...inSets(
      mod.expenses.map((expense) => [expense.label, amountToInput(expense.amount, locale)]),
      expenseSets,
    ),
    amountToInput(mod.estimate, locale),
    ...inSets(
      mod.links.map((link) => [link.url, link.label]),
      linkSets,
    ),
    needsOf(mod, carMods)
      .map((needed) => needed.name)
      .join(NEEDS_SEPARATOR + " "),
    mod.notes,
  ]);
  return [titleRow(words, expenseSets, linkSets), ...rows];
}
