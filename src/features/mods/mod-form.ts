// The modification form as plain data: what each field holds as text, the
// rules for moving through the timeline, and how it all becomes a
// modification. No React and no storage here, so it can be tested alone.
import { isDay } from "@/domain/dates";
import { normalizeUrl } from "@/domain/links";
import { amountToInput, parseAmount } from "@/domain/money";
import {
  MOD_STATUSES,
  estimateOnLeavingPlan,
  type Expense,
  type Mod,
  type ModDraft,
  type ModLink,
  type ModPriority,
  type ModStatus,
  type StepDates,
} from "@/domain/mod";
import type { Photo, PhotoDraft } from "@/domain/photo";
import type { PhotoChanges } from "@/data/mods";
import type { ReadingDraft } from "@/domain/mileage";
import { checkOptionalOdometer, type ReadingContext, type Units } from "@/features/mileage/mileage-forms";
import { spelledAs, type ModNames } from "@/domain/terms";
import { prune, reached } from "@/domain/timeline";
import { problem, type Problem } from "@/i18n/problem";
import { fail, ok, type Result } from "@/lib/result";

/** Rows carry a key so React keeps each row's input when another row is removed. */
export interface ExpenseRow {
  key: number;
  label: string;
  amount: string;
}

export interface LinkRow {
  key: number;
  url: string;
  label: string;
}

/** A photo in the form: one already stored, or one picked now and saved with the form. */
export type PhotoRow = { key: number; kind: "stored"; id: number; thumb: Blob } | { key: number; kind: "new"; draft: PhotoDraft };

export interface ModFormState {
  name: string;
  brand: string;
  category: string;
  priority: ModPriority;
  status: ModStatus;
  /** Dates of every step, kept while the form is open so moving back and forth loses nothing. */
  dates: StepDates;
  /**
   * A new modification starts as "planned today" without anyone having said so.
   * Picking another step before touching that date takes it back: a part added
   * as already installed should not claim it was planned today.
   */
  plannedIsGuess: boolean;
  expenses: ExpenseRow[];
  /**
   * What it was expected to cost, as typed; used only once it is past Planned.
   * A planned one starts with what it adds up to, so moving it on in the form
   * shows the price it was planned at.
   */
  estimate: string;
  links: LinkRow[];
  /** Ids of the car's other modifications this one needs. */
  dependsOn: number[];
  notes: string;
  photos: PhotoRow[];
  /** Stored photos taken off the form; deleted when it is saved. */
  removedPhotoIds: number[];
  /** The odometer when it was installed, as typed (in the chosen unit); used only when installed. */
  installKm: string;
}

/** What each part of the form's screen gets: the whole form, and `update` to apply one of the rules below to it. */
export interface ModFormFieldProps {
  form: ModFormState;
  update: (apply: (form: ModFormState) => ModFormState) => void;
}

// Row keys only need to be unique among the rows on screen, so a simple counter does.
let lastKey = 0;
const newKey = () => ++lastKey;
const emptyExpense = (): ExpenseRow => ({ key: newKey(), label: "", amount: "" });
const emptyLink = (): LinkRow => ({ key: newKey(), url: "", label: "" });

export interface InitialModForm {
  mod?: Mod;
  /** The modification's stored photos. */
  photos?: Photo[];
  /** The odometer at install already logged, as text for the input. */
  installKm?: string;
  today: string;
  locale: string;
}

export function initialModForm({ mod, photos = [], installKm = "", today, locale }: InitialModForm): ModFormState {
  if (!mod) {
    return {
      name: "",
      brand: "",
      category: "",
      priority: "medium",
      status: "planned",
      dates: { planned: today },
      plannedIsGuess: true,
      expenses: [emptyExpense()],
      estimate: "",
      links: [emptyLink()],
      dependsOn: [],
      notes: "",
      photos: [],
      removedPhotoIds: [],
      installKm: "",
    };
  }
  const expenses = mod.expenses.map((e) => ({ key: newKey(), label: e.label, amount: amountToInput(e.amount, locale) }));
  const links = mod.links.map((l) => ({ key: newKey(), url: l.url, label: l.label }));
  return {
    name: mod.name,
    brand: mod.brand,
    category: mod.category,
    priority: mod.priority,
    status: mod.status,
    dates: mod.dates,
    plannedIsGuess: false,
    expenses: expenses.length > 0 ? expenses : [emptyExpense()],
    estimate: amountToInput(estimateOnLeavingPlan(mod), locale),
    links: links.length > 0 ? links : [emptyLink()],
    dependsOn: mod.dependsOn,
    notes: mod.notes,
    photos: photos.map((photo) => ({ key: newKey(), kind: "stored", id: photo.id, thumb: photo.thumb })),
    removedPhotoIds: [],
    installKm,
  };
}

export function addPhotoDrafts(form: ModFormState, drafts: PhotoDraft[]): ModFormState {
  return { ...form, photos: [...form.photos, ...drafts.map((draft): PhotoRow => ({ key: newKey(), kind: "new", draft }))] };
}

export function removePhoto(form: ModFormState, key: number): ModFormState {
  const row = form.photos.find((photo) => photo.key === key);
  if (!row) return form;
  return {
    ...form,
    photos: form.photos.filter((photo) => photo.key !== key),
    removedPhotoIds: row.kind === "stored" ? [...form.removedPhotoIds, row.id] : form.removedPhotoIds,
  };
}

/** What to store and delete when the form is saved. */
export function photoChanges(form: ModFormState): PhotoChanges {
  return {
    add: form.photos.flatMap((photo) => (photo.kind === "new" ? [photo.draft] : [])),
    remove: form.removedPhotoIds,
  };
}

/** Moves the form to `next`; that step gets `today` unless it already has a date. */
export function chooseStatus(form: ModFormState, next: ModStatus, today: string): ModFormState {
  const dates = { ...form.dates };
  if (form.plannedIsGuess && next !== "planned") delete dates.planned;
  if (!dates[next]) dates[next] = today;
  return { ...form, status: next, dates, plannedIsGuess: false };
}

export function setStepDate(form: ModFormState, step: ModStatus, day: string): ModFormState {
  return {
    ...form,
    dates: { ...form.dates, [step]: day },
    plannedIsGuess: form.plannedIsGuess && step !== "planned",
  };
}

export function updateExpense(form: ModFormState, key: number, change: Partial<Omit<ExpenseRow, "key">>): ModFormState {
  return { ...form, expenses: form.expenses.map((row) => (row.key === key ? { ...row, ...change } : row)) };
}

/** Removing the last row leaves one empty row to type in. */
export function removeExpense(form: ModFormState, key: number): ModFormState {
  const expenses = form.expenses.filter((row) => row.key !== key);
  return { ...form, expenses: expenses.length > 0 ? expenses : [emptyExpense()] };
}

/** A tapped idea fills the first row without a label, or starts a new row. */
export function addExpenseIdea(form: ModFormState, label: string): ModFormState {
  const unlabeled = form.expenses.find((row) => !row.label.trim());
  if (unlabeled) return updateExpense(form, unlabeled.key, { label });
  return { ...form, expenses: [...form.expenses, { ...emptyExpense(), label }] };
}

export function updateLink(form: ModFormState, key: number, change: Partial<Omit<LinkRow, "key">>): ModFormState {
  return { ...form, links: form.links.map((row) => (row.key === key ? { ...row, ...change } : row)) };
}

export function addLink(form: ModFormState): ModFormState {
  return { ...form, links: [...form.links, emptyLink()] };
}

/** There is always at least one link row to paste into. */
export function canRemoveLink(form: ModFormState): boolean {
  return form.links.length > 1;
}

export function removeLink(form: ModFormState, key: number): ModFormState {
  if (!canRemoveLink(form)) return form;
  return { ...form, links: form.links.filter((row) => row.key !== key) };
}

/** A tapped label names the first link row without one, or starts a new row. */
export function addLinkLabel(form: ModFormState, label: string): ModFormState {
  const unlabeled = form.links.find((row) => !row.label.trim());
  if (unlabeled) return updateLink(form, unlabeled.key, { label });
  return { ...form, links: [...form.links, { ...emptyLink(), label }] };
}

/** Makes this modification need another one; picking it twice changes nothing. */
export function addNeed(form: ModFormState, modId: number): ModFormState {
  if (form.dependsOn.includes(modId)) return form;
  return { ...form, dependsOn: [...form.dependsOn, modId] };
}

export function removeNeed(form: ModFormState, modId: number): ModFormState {
  return { ...form, dependsOn: form.dependsOn.filter((id) => id !== modId) };
}

/** The sum of the amounts typed so far; rows that are not amounts yet count as nothing. */
export function expensesTotal(form: ModFormState, locale: string): number {
  return form.expenses.reduce((sum, row) => sum + (parseAmount(row.amount, locale) || 0), 0);
}

/**
 * The modification the form describes, or what to fix first. A brand, category
 * or label that is on one of the lists in `names` is written the way the list spells it.
 */
export function toModDraft(form: ModFormState, locale: string, names: ModNames): Result<ModDraft, Problem> {
  const name = form.name.trim();
  if (!name) return fail(problem("modForm.errors.needName"));

  const links = checkLinks(form.links, names.linkLabel);
  if (!links.ok) return links;
  const expenses = checkExpenses(form.expenses, locale, names.expenseLabel);
  if (!expenses.ok) return expenses;
  const estimate = checkEstimate(form.estimate, form.status, locale);
  if (!estimate.ok) return estimate;
  const dates = checkDates(form.dates, form.status);
  if (!dates.ok) return dates;

  return ok({
    name,
    brand: spelledAs(names.brand, form.brand),
    category: spelledAs(names.category, form.category),
    priority: form.priority,
    status: form.status,
    dates: dates.value,
    expenses: expenses.value,
    // undefined rather than left out, so that saving over a stored estimate removes it
    estimate: estimate.value,
    notes: form.notes.trim(),
    links: links.value,
    dependsOn: form.dependsOn,
  });
}

function checkLinks(rows: LinkRow[], labels: readonly string[]): Result<ModLink[], Problem> {
  const links: ModLink[] = [];
  for (const row of rows) {
    const typed = row.url.trim();
    if (!typed) continue;
    const url = normalizeUrl(typed);
    if (!url) return fail(problem("modForm.errors.badLink", { typed }));
    links.push({ url, label: spelledAs(labels, row.label) });
  }
  return ok(links);
}

function checkExpenses(rows: ExpenseRow[], locale: string, labels: readonly string[]): Result<Expense[], Problem> {
  const expenses: Expense[] = [];
  for (const row of rows) {
    const label = spelledAs(labels, row.label);
    const typed = row.amount.trim();
    if (!typed) {
      if (label) return fail(problem("modForm.errors.needAmount", { label }));
      continue;
    }
    const amount = parseAmount(row.amount, locale);
    if (amount === undefined) return fail(problem("modForm.errors.badAmount", { typed }));
    expenses.push({ label, amount });
  }
  return ok(expenses);
}

/** The estimate to keep: none while planned, or when the field is empty or zero. */
function checkEstimate(typed: string, status: ModStatus, locale: string): Result<number | undefined, Problem> {
  const text = typed.trim();
  if (status === "planned" || !text) return ok(undefined);
  const amount = parseAmount(text, locale);
  if (amount === undefined) return fail(problem("modForm.errors.badEstimate", { typed: text }));
  return ok(amount > 0 ? amount : undefined);
}

/** Dates of the steps reached at `status`; an unreadable one is an error rather than silently dropped. */
function checkDates(dates: StepDates, status: ModStatus): Result<StepDates, Problem> {
  for (const step of MOD_STATUSES) {
    const day = dates[step];
    if (day && reached(step, status) && !isDay(day)) {
      return fail(problem(`modForm.errors.badDate.${step}`));
    }
  }
  return ok(prune(dates, status));
}

/**
 * The odometer reading to keep with the modification: the typed one, dated the
 * day it was installed (today if that has no date), while it is installed;
 * none otherwise. An empty field means none.
 */
export function installReadingOf(
  draft: Pick<ModDraft, "status" | "dates">,
  installKm: string,
  context: ReadingContext,
  units: Units,
): Result<ReadingDraft | null, Problem> {
  if (draft.status !== "installed") return ok(null);
  return checkOptionalOdometer(installKm, draft.dates.installed ?? context.today, context, units);
}
