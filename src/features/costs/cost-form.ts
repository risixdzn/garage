// The cost forms as plain data: what each field holds as text, how the months
// of a recurring cost are picked, and how it all becomes a payment or a
// schedule. No React and no storage here, so it can be tested alone.
import {
  monthsEvery,
  pastDueDays,
  type Cost,
  type CostDraft,
  type CostType,
  type EditScope,
  type Recurring,
  type RecurringDraft,
  type Settlement,
} from "@/domain/costs";
import { isDay } from "@/domain/dates";
import { readingFor, type Reading } from "@/domain/mileage";
import { amountToInput, parseAmount } from "@/domain/money";
import { checkOptionalOdometer, type ReadingContext, type Units } from "@/features/mileage/mileage-forms";
import { problem, type Problem } from "@/i18n/problem";
import { fail, ok, type Result } from "@/lib/result";

export type Repeat = "once" | "recurring";

export interface CostFormState {
  carId: number;
  type: CostType;
  /** As typed. */
  amount: string;
  /** The day it was paid; for a recurring cost, the day of its first payment. */
  date: string;
  note: string;
  repeat: Repeat;
  /** The months of the year a recurring cost is paid in, 1 to 12, in order; never none. */
  months: number[];
  /** The last day of a recurring cost; empty while it goes on. */
  end: string;
  /** Whether an edit of a recurring cost also changes its payments already due, or only the ones from today on. */
  scope: EditScope;
  /** For fuel paid once: how much went in, as typed in the chosen volume unit; empty for not saying. */
  liters: string;
  /** For fuel paid once: what the odometer showed, as typed in the chosen distance unit; empty for not saying. */
  odometer: string;
}

/** What the two fuel fields hold. */
export type FuelTexts = Pick<CostFormState, "liters" | "odometer">;

/** The fuel fields of a form about something else: empty. */
const NO_FUEL: FuelTexts = { liters: "", odometer: "" };

export interface InitialCostForm {
  /** The car a new cost starts on. */
  carId: number;
  /** The kind a new cost starts as: fuel, the one logged most often, unless said. */
  type?: CostType;
  /** How a new cost starts: paid once, unless said. */
  repeat?: Repeat;
  /** A one-off payment to edit… */
  cost?: Cost;
  /** …or a recurring cost to edit. */
  recurring?: Recurring;
  today: string;
  locale: string;
  /** The litres and odometer of `cost` as its fields show them, in the chosen units. */
  fuel: FuelTexts;
}

const monthOf = (day: string) => Number(day.slice(5, 7));

export function initialCostForm({
  carId,
  type = "fuel",
  repeat = "once",
  cost,
  recurring,
  today,
  locale,
  fuel,
}: InitialCostForm): CostFormState {
  if (recurring) {
    return {
      carId: recurring.carId,
      type: recurring.type,
      amount: amountToInput(recurring.amount, locale),
      date: recurring.start,
      note: recurring.note,
      repeat: "recurring",
      months: recurring.months,
      end: recurring.end || "",
      scope: "fromToday",
      ...NO_FUEL,
    };
  }
  if (cost) {
    return {
      carId: cost.carId,
      type: cost.type,
      amount: amountToInput(cost.amount, locale),
      date: cost.date,
      note: cost.note,
      repeat: "once",
      months: [monthOf(cost.date)],
      end: "",
      scope: "fromToday",
      ...fuel,
    };
  }
  return {
    carId,
    type,
    amount: "",
    date: today,
    note: "",
    repeat,
    months: [monthOf(today)],
    end: "",
    scope: "fromToday",
    ...NO_FUEL,
  };
}

/** Litres and odometer are asked for fuel paid once: a fill-up. */
export function asksForFuel(form: Pick<CostFormState, "type" | "repeat">): boolean {
  return form.type === "fuel" && form.repeat === "once";
}

/** Editing a recurring cost that already had payments asks whether the change rewrites them too. */
export function asksForScope(recurring: Recurring | undefined, today: string): boolean {
  return recurring !== undefined && pastDueDays(recurring, today).length > 0;
}

/** How often a recurring cost is paid, counted from the month of its first payment. */
export const PRESETS = ["monthly", "quarterly", "twiceAYear", "yearly"] as const;
export type Preset = (typeof PRESETS)[number];

const PRESET_STEPS: Record<Preset, 1 | 3 | 6 | 12> = { monthly: 1, quarterly: 3, twiceAYear: 6, yearly: 12 };

/**
 * The months of `preset`, counted from the date's month. While the date can't
 * be read, from the first month chosen: the same choice stays on when months
 * already have that shape.
 */
function presetMonths(preset: Preset, form: CostFormState): number[] {
  return monthsEvery(PRESET_STEPS[preset], isDay(form.date) ? monthOf(form.date) : form.months[0]);
}

export function applyPreset(form: CostFormState, preset: Preset): CostFormState {
  return { ...form, months: presetMonths(preset, form) };
}

/** The preset the chosen months are, if any, so its button shows as on. */
export function presetOf(form: CostFormState): Preset | undefined {
  const months = form.months.join(",");
  return PRESETS.find((preset) => presetMonths(preset, form).join(",") === months);
}

/**
 * Moves the date (for a recurring cost, its first payment). Months that are one
 * of the quick choices move with it, so "once a year" stays in the first
 * payment's month; months picked by hand stay as they are.
 */
export function setDate(form: CostFormState, date: string): CostFormState {
  const preset = presetOf(form);
  const moved = { ...form, date };
  return preset ? applyPreset(moved, preset) : moved;
}

/** Adds or takes away a month; the last one chosen stays. */
export function toggleMonth(form: CostFormState, month: number): CostFormState {
  if (!form.months.includes(month)) return { ...form, months: [...form.months, month].sort((a, b) => a - b) };
  if (form.months.length === 1) return form;
  return { ...form, months: form.months.filter((each) => each !== month) };
}

/** A typed amount: more than zero. */
function checkAmount(typed: string, locale: string): Result<number, Problem> {
  const text = typed.trim();
  if (!text) return fail(problem("costs.errors.needAmount"));
  if (/[-−]/.test(text)) return fail(problem("costs.errors.negative"));
  const amount = parseAmount(text, locale);
  if (amount === undefined) return fail(problem("costs.errors.badAmount", { typed: text }));
  if (amount === 0) return fail(problem("costs.errors.needAmount"));
  return ok(amount);
}

/** How the fuel fields are read: the odometer like any reading, the litres in the chosen volume unit. */
export interface FuelUnits extends Units {
  /** A typed volume in the chosen unit, as litres; undefined if it isn't a number. */
  parseVolume: (typed: string) => number | undefined;
}

/** What a fill-up's litres and odometer are checked against. */
export interface FuelContext {
  odometer: ReadingContext;
  /**
   * The stored litres and the text the field started with. If the text is left
   * as it was, the stored value is kept exactly (the field shows it rounded).
   */
  originalLiters?: { text: string; liters: number };
}

/**
 * The context for the cost being edited (none for a new one): its own reading
 * among the car's `readings` does not count against it, and `shown` is what
 * its fuel fields started with.
 */
export function fuelContext(cost: Cost | undefined, shown: FuelTexts, readings: Reading[], today: string): FuelContext {
  return {
    odometer: {
      readings,
      editingId: cost && readingFor(readings, { costId: cost.id })?.id,
      today,
      original: cost?.km === undefined ? undefined : { text: shown.odometer, km: cost.km },
    },
    originalLiters: cost?.liters === undefined ? undefined : { text: shown.liters, liters: cost.liters },
  };
}

/** Typed litres: more than zero; an empty field is fine and gives undefined. */
function checkLiters(
  typed: string,
  original: FuelContext["originalLiters"],
  units: Pick<FuelUnits, "parseVolume">,
): Result<number | undefined, Problem> {
  const text = typed.trim();
  if (!text) return ok(undefined);
  const liters = original && text === original.text.trim() ? original.liters : units.parseVolume(text);
  if (liters === undefined || liters <= 0) return fail(problem("costs.errors.badLiters", { typed: text }));
  return ok(liters);
}

/**
 * A one-off payment from the form, or what to fix first. A fill-up can say its
 * litres and odometer; any other cost has neither, whatever its fields hold.
 */
export function toCostDraft(form: CostFormState, locale: string, context: FuelContext, units: FuelUnits): Result<CostDraft, Problem> {
  const amount = checkAmount(form.amount, locale);
  if (!amount.ok) return amount;
  if (!isDay(form.date)) return fail(problem("costs.errors.badDate"));
  const draft: CostDraft = { type: form.type, amount: amount.value, date: form.date, note: form.note.trim() };
  if (!asksForFuel(form)) return ok(draft);
  const liters = checkLiters(form.liters, context.originalLiters, units);
  if (!liters.ok) return liters;
  const reading = checkOptionalOdometer(form.odometer, form.date, context.odometer, units);
  if (!reading.ok) return reading;
  if (liters.value !== undefined) draft.liters = liters.value;
  if (reading.value) draft.km = reading.value.km;
  return ok(draft);
}

/**
 * What a litre cost at this fill-up, to show while typing; undefined until the
 * amount and the litres can both be read.
 */
export function pricePerLiter(form: CostFormState, locale: string, units: Pick<FuelUnits, "parseVolume">): number | undefined {
  if (!asksForFuel(form)) return undefined;
  const amount = checkAmount(form.amount, locale);
  const liters = checkLiters(form.liters, undefined, units);
  return amount.ok && liters.ok && liters.value !== undefined ? amount.value / liters.value : undefined;
}

/** A recurring cost from the form, or what to fix first. An empty end means it goes on. */
export function toRecurringDraft(form: CostFormState, locale: string): Result<RecurringDraft, Problem> {
  const amount = checkAmount(form.amount, locale);
  if (!amount.ok) return amount;
  if (!isDay(form.date)) return fail(problem("costs.errors.badStart"));
  const draft = { type: form.type, amount: amount.value, months: form.months, start: form.date, note: form.note.trim() };
  if (!form.end) return ok(draft);
  if (!isDay(form.end)) return fail(problem("costs.errors.badEnd"));
  if (form.end < form.date) return fail(problem("costs.errors.endBeforeStart"));
  return ok({ ...draft, end: form.end });
}

/** One payment of a recurring cost, as typed. */
export interface PaymentFormState {
  amount: string;
  date: string;
  note: string;
}

/** What a payment's form starts with: what was stored for it, or what the schedule says. */
export function initialPaymentForm(recurring: Recurring, due: string, stored: Cost | undefined, locale: string): PaymentFormState {
  if (stored && !stored.skipped) return { amount: amountToInput(stored.amount, locale), date: stored.date, note: stored.note };
  return { amount: amountToInput(recurring.amount, locale), date: due, note: recurring.note };
}

/** The payment as made, or what to fix first. */
export function toPayment(form: PaymentFormState, locale: string): Result<Exclude<Settlement, "skipped">, Problem> {
  const amount = checkAmount(form.amount, locale);
  if (!amount.ok) return amount;
  if (!isDay(form.date)) return fail(problem("costs.errors.badDate"));
  return ok({ amount: amount.value, date: form.date, note: form.note.trim() });
}
