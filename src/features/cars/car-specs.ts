import { TEXT_SPECS, type Car, type TextSpec } from "@/domain/car";
import { formatDay } from "@/domain/dates";
import { formatMoney } from "@/domain/money";

export interface SpecRow {
  /** Which fact this is; its label is under "car.specs" in the translations. */
  spec: TextSpec | "purchased" | "paid";
  value: string;
}

/** The car's facts that are filled in, in the order they are shown, with dates and money written for `locale`. */
export function specRows(car: Car, currency: string, locale: string): SpecRow[] {
  const rows: SpecRow[] = [];
  for (const spec of TEXT_SPECS) {
    const value = car[spec];
    if (value) rows.push({ spec, value });
  }
  if (car.purchaseDate) rows.push({ spec: "purchased", value: formatDay(car.purchaseDate, locale) });
  if (car.purchasePrice !== undefined) rows.push({ spec: "paid", value: formatMoney(car.purchasePrice, currency, locale) });
  return rows;
}
