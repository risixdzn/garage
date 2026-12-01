// Fuel volumes are kept in litres; gallons (US) are converted on the way in and
// out, unrounded, so a number typed in gallons comes back the same.
import { regionOf } from "./locale";
import { parseAmount } from "./money";

export const VOLUME_UNITS = ["l", "gal"] as const;
export type VolumeUnit = (typeof VOLUME_UNITS)[number];

export const LITERS_PER_GALLON = 3.785411784;

/** How each unit is written after a number. */
export const VOLUME_SYMBOLS: Record<VolumeUnit, string> = { l: "L", gal: "gal" };

export function isVolumeUnit(value: unknown): value is VolumeUnit {
  return VOLUME_UNITS.some((unit) => unit === value);
}

export function toLiters(value: number, unit: VolumeUnit): number {
  return unit === "gal" ? value * LITERS_PER_GALLON : value;
}

export function fromLiters(liters: number, unit: VolumeUnit): number {
  return unit === "gal" ? liters / LITERS_PER_GALLON : liters;
}

/** More than any tank takes: a bigger number is a slip of the thumb. */
const MAX_LITERS = 1000;

/**
 * A typed volume in `unit`, as litres; undefined if it isn't a number or is more than a tank could take. A lone
 * "," or "." is the decimal mark whatever the language: pumps show three
 * decimals ("40,123"), and nobody pumps a thousand litres.
 */
export function parseVolume(typed: string, unit: VolumeUnit, locale: string): number | undefined {
  const text = typed.trim();
  const value = /^\d+[.,]\d+$/.test(text) ? Number(text.replace(",", ".")) : parseAmount(text, locale);
  if (value === undefined) return undefined;
  const liters = toLiters(value, unit);
  return liters <= MAX_LITERS ? liters : undefined;
}

/** Gallons where fuel is sold by the gallon (US, Liberia, Myanmar); litres everywhere else. */
export function volumeUnitForLocale(locale: string): VolumeUnit {
  const region = regionOf(locale);
  return region && ["US", "LR", "MM"].includes(region) ? "gal" : "l";
}

/** "40,5 L" or "10.7 gal": up to two decimals, written the way the language writes numbers. */
export function formatVolume(liters: number, unit: VolumeUnit, locale: string): string {
  return fromLiters(liters, unit).toLocaleString(locale, { maximumFractionDigits: 2 }) + " " + VOLUME_SYMBOLS[unit];
}
