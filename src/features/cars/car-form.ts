// The car form as plain data: what each field holds as text, and how that
// text becomes a car. No React and no storage here, so it can be tested alone.
import { TEXT_SPECS, type Car, type CarDraft, type TextSpec } from "@/domain/car";
import { isDay } from "@/domain/dates";
import { amountToInput, parseAmount } from "@/domain/money";
import { spelledAs } from "@/domain/terms";
import { problem, type Problem } from "@/i18n/problem";
import { fail, ok, type Result } from "@/lib/result";

export type CarFormValues = Record<"name" | "make" | "model" | "year" | "purchaseDate" | "purchasePrice" | "notes" | TextSpec, string>;

const EMPTY: CarFormValues = {
  name: "",
  make: "",
  model: "",
  year: "",
  engine: "",
  displacement: "",
  power: "",
  fuel: "",
  transmission: "",
  drivetrain: "",
  color: "",
  purchaseDate: "",
  purchasePrice: "",
  notes: "",
};

/** The fields filled in from a car, or empty for a new one. */
export function carFormValues(car: Car | undefined, locale: string): CarFormValues {
  if (!car) return { ...EMPTY };
  const values: CarFormValues = {
    ...EMPTY,
    name: car.name,
    make: car.make,
    model: car.model,
    notes: car.notes,
    year: car.year === undefined ? "" : String(car.year),
    purchaseDate: car.purchaseDate || "",
    purchasePrice: amountToInput(car.purchasePrice, locale),
  };
  for (const spec of TEXT_SPECS) values[spec] = car[spec] || "";
  return values;
}

/** The year field keeps only digits, at most four. */
export function cleanYear(typed: string): string {
  return typed.replace(/\D/g, "").slice(0, 4);
}

/** The car the form describes, or what to fix first. A make that is among `makes`, the saved ones, is written the way it was saved. */
export function toCarDraft(values: CarFormValues, locale: string, makes: readonly string[]): Result<CarDraft, Problem> {
  const name = values.name.trim();
  const make = spelledAs(makes, values.make);
  const model = values.model.trim();
  if (!name && !make && !model) return fail(problem("carForm.errors.needName"));

  const typedPrice = values.purchasePrice.trim();
  const purchasePrice = parseAmount(values.purchasePrice, locale);
  if (typedPrice && purchasePrice === undefined) {
    return fail(problem("carForm.errors.badPrice", { typed: typedPrice }));
  }
  if (values.purchaseDate && !isDay(values.purchaseDate)) {
    return fail(problem("carForm.errors.badDate"));
  }

  const year = parseInt(values.year, 10);
  const draft: CarDraft = {
    name,
    make,
    model,
    year: Number.isFinite(year) ? year : undefined,
    purchaseDate: values.purchaseDate || undefined,
    purchasePrice,
    notes: values.notes.trim(),
  };
  for (const spec of TEXT_SPECS) draft[spec] = values[spec].trim() || undefined;
  return ok(draft);
}
