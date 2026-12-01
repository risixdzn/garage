// Fuel consumption, worked out from the fill-ups: the fuel costs that say how
// many litres went in and what the odometer showed.
import type { Cost } from "./costs";
import { fromKm, type DistanceUnit } from "./distance";
import { regionOf } from "./locale";
import { fromLiters, type VolumeUnit } from "./volume";

/** A stretch between two fill-ups with an odometer, and the fuel that went in to cover it. */
export interface Leg {
  /** The day of the fill-up that ends it. */
  date: string;
  km: number;
  liters: number;
  amount: number;
}

/** A fill-up: a fuel cost paid at the pump. A recurring fuel cost's payments say nothing about what went into the tank. */
export function isFillUp(cost: Cost): boolean {
  return cost.type === "fuel" && cost.recurringId === undefined && !cost.skipped;
}

/**
 * The stretches the fill-ups add up to, oldest first. A stretch runs from one
 * fill-up with an odometer to the next one; the fuel that covered it is what
 * went in after its start, up to and including its end (topping the tank up
 * again; fill-ups at the same odometer count as one). A fill-up without litres
 * in between leaves the fuel unknown, so the stretch is dropped and counting
 * starts again. On one day, a fill-up without an odometer counts after the others.
 */
export function fuelLegs(costs: readonly Cost[]): Leg[] {
  const fills = costs.filter(isFillUp).sort((a, b) => a.date.localeCompare(b.date) || kmOrLast(a) - kmOrLast(b) || a.id - b.id);
  const legs: Leg[] = [];
  let startKm: number | undefined;
  // where the latest stretch ended, while nothing else happened since
  let endedAt: number | undefined;
  let open = { liters: 0, amount: 0 };
  for (const fill of fills) {
    if (startKm !== undefined && fill.liters !== undefined) {
      open = { liters: open.liters + fill.liters, amount: open.amount + fill.amount };
      if (fill.km === undefined) continue;
      const last = legs[legs.length - 1];
      if (fill.km === endedAt && last) {
        // the tank topped up again where the last stretch ended: that fuel covered it too
        last.liters += open.liters;
        last.amount += open.amount;
      } else if (fill.km > startKm) {
        legs.push({ date: fill.date, km: fill.km - startKm, ...open });
        endedAt = fill.km;
      } else endedAt = undefined;
    } else endedAt = undefined;
    // a new stretch starts at this fill-up's odometer; without one, nothing can be measured until the next
    startKm = fill.km;
    open = { liters: 0, amount: 0 };
  }
  return legs;
}

/** Fill-ups of one day in odometer order; one without an odometer after the others. */
function kmOrLast(cost: Cost): number {
  return cost.km === undefined ? Number.POSITIVE_INFINITY : cost.km;
}

/** Distance per fuel over some stretches, and what each kilometre cost. */
export interface Consumption {
  kmPerLiter: number;
  costPerKm: number;
  pricePerLiter: number;
  km: number;
  liters: number;
}

export interface FuelSummary {
  /** Fill-ups that say both the litres and the odometer: with two or more and still no average, one without litres came between them. */
  complete: number;
  /** Over every stretch measured; undefined until two fill-ups have litres and an odometer. */
  average?: Consumption;
  /** Over the latest stretch. */
  last?: Consumption & { date: string };
  /** How the latest stretch compares with the average: 0.05 is 5% further per litre. Only with more than one stretch. */
  lastVersusAverage?: number;
}

export function fuelSummary(costs: readonly Cost[]): FuelSummary {
  const legs = fuelLegs(costs);
  const latest = legs[legs.length - 1];
  const complete = costs.filter((cost) => isFillUp(cost) && cost.liters !== undefined && cost.km !== undefined).length;
  if (!latest) return { complete };
  const average = consumptionOver(legs);
  const last = { ...consumptionOver([latest]), date: latest.date };
  return { complete, average, last, lastVersusAverage: legs.length > 1 ? last.kmPerLiter / average.kmPerLiter - 1 : undefined };
}

/** The consumption over some stretches together: all their distance over all their fuel. */
export function consumptionOver(legs: readonly Leg[]): Consumption {
  const km = legs.reduce((total, leg) => total + leg.km, 0);
  const liters = legs.reduce((total, leg) => total + leg.liters, 0);
  const amount = legs.reduce((total, leg) => total + leg.amount, 0);
  return { kmPerLiter: km / liters, costPerKm: amount / km, pricePerLiter: amount / liters, km, liters };
}

/** How consumption is written: distance per volume (km/l, mpg), or volume per 100 of distance (L/100 km). */
export const ECONOMY_STYLES = ["perVolume", "per100"] as const;
export type EconomyStyle = (typeof ECONOMY_STYLES)[number];

export function isEconomyStyle(value: unknown): value is EconomyStyle {
  return ECONOMY_STYLES.some((style) => style === value);
}

/** Litres per 100 km where that is how people say it (most of Europe, Canada, Australia, China…); distance per volume elsewhere (Brazil, the US, the UK, India, Japan…). */
export function economyStyleForLocale(locale: string): EconomyStyle {
  const per100 = [
    "AT",
    "AU",
    "BE",
    "CA",
    "CH",
    "CN",
    "CZ",
    "DE",
    "DK",
    "ES",
    "FI",
    "FR",
    "GR",
    "HU",
    "IE",
    "IT",
    "NL",
    "NO",
    "NZ",
    "PL",
    "PT",
    "RO",
    "RU",
    "SE",
    "TR",
    "ZA",
  ];
  const region = regionOf(locale);
  return region && per100.includes(region) ? "per100" : "perVolume";
}

/** A consumption in kilometres per litre as the number to show, in the chosen units and style. */
export function economyValue(kmPerLiter: number, distance: DistanceUnit, volume: VolumeUnit, style: EconomyStyle): number {
  // distance per one unit of volume: a gallon holds more litres, so it goes further
  const perVolume = fromKm(kmPerLiter, distance) / fromLiters(1, volume);
  return style === "per100" ? 100 / perVolume : perVolume;
}
