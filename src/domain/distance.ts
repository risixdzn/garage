// Distances are kept in kilometres; a car with a miles odometer is converted on
// the way in and out (unrounded, so a number typed in miles comes back the same).
import { regionOf } from "./locale";

export const DISTANCE_UNITS = ["km", "mi"] as const;
export type DistanceUnit = (typeof DISTANCE_UNITS)[number];

export const KM_PER_MILE = 1.609344;

export function isDistanceUnit(value: unknown): value is DistanceUnit {
  return DISTANCE_UNITS.includes(value as DistanceUnit);
}

export function toKm(value: number, unit: DistanceUnit): number {
  return unit === "mi" ? value * KM_PER_MILE : value;
}

export function fromKm(km: number, unit: DistanceUnit): number {
  return unit === "mi" ? km / KM_PER_MILE : km;
}

/** Miles in the countries whose roads use them (US, UK, Liberia, Myanmar); kilometres everywhere else. */
export function unitForLocale(locale: string): DistanceUnit {
  const region = regionOf(locale);
  return region && ["US", "GB", "LR", "MM"].includes(region) ? "mi" : "km";
}

/** "12.345 km" or "7,671 mi": whole units, written the way the language writes numbers. */
export function formatDistance(km: number, unit: DistanceUnit, locale: string): string {
  return Math.round(fromKm(km, unit)).toLocaleString(locale) + " " + unit;
}
