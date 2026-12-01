// A car in the garage, with the facts the person cares to write down.
import type { ServiceInterval } from "./mileage";

/** Optional facts written as free text, so any market's wording fits. In the order they are shown. */
export const TEXT_SPECS = ["engine", "displacement", "power", "fuel", "transmission", "drivetrain", "color"] as const;
export type TextSpec = (typeof TEXT_SPECS)[number];

export type CarSpecs = Partial<Record<TextSpec, string>> & {
  purchaseDate?: string; // YYYY-MM-DD
  purchasePrice?: number;
};

export interface Car extends CarSpecs {
  id: number;
  name: string; // what the person calls it, e.g. "The Civic"
  make: string;
  model: string;
  year?: number;
  notes: string;
  /** The photo shown on the garage card and as the banner; without it, the car's first photo is used. */
  coverPhotoId?: number;
  /** How often it should be serviced; the app's default when not set. */
  serviceInterval?: ServiceInterval;
  createdAt: number;
}

/** What the person fills in; the rest is managed by storage. */
export type CarDraft = Omit<Car, "id" | "createdAt" | "coverPhotoId" | "serviceInterval">;

/** "1994 Mazda MX-5" */
function makeAndModel(car: Pick<Car, "year" | "make" | "model">): string {
  return [car.year, car.make, car.model].filter(Boolean).join(" ");
}

/** The nickname, or year, make and model when there is none. */
export function carTitle(car: Pick<Car, "name" | "year" | "make" | "model">): string {
  return car.name || makeAndModel(car);
}

/** Year, make and model under a nickname; nothing when they are already the title. */
export function carSubtitle(car: Pick<Car, "name" | "year" | "make" | "model">): string {
  return car.name ? makeAndModel(car) : "";
}
