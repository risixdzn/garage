import { useTranslation } from "react-i18next";
import { formatDay } from "@/domain/dates";
import { formatDistance, fromKm, toKm, type DistanceUnit } from "@/domain/distance";
import { economyValue } from "@/domain/fuel";
import { amountToInput, currencySymbol, formatMoney, parseAmount } from "@/domain/money";
import { formatVolume, fromLiters, parseVolume, toLiters, type VolumeUnit } from "@/domain/volume";
import { useFormatSettings } from "./format-settings";
import { isAppLanguage, type AppLanguage } from "./languages";

export interface Format {
  /** The app's language, which also decides how dates and numbers are written. */
  language: AppLanguage;
  /**
   * The currency prices are shown in: the one chosen in Settings, or the one of the
   * phone's language and region. Never the app language's, so switching the language
   * doesn't relabel amounts already entered.
   */
  currency: string;
  money: (amount: number) => string;
  /** Money rounded to whole units, for rough figures and big totals: "R$ 9.783". */
  roughMoney: (amount: number) => string;
  day: (day: string) => string;
  currencySymbol: string;
  /** Kilometres or miles: the one chosen in Settings, or the phone's region's. */
  distanceUnit: DistanceUnit;
  /** A month ("YYYY-MM") by name: "Mar", "March 2026", "M"… as `options` ask. */
  month: (month: string, options: Intl.DateTimeFormatOptions) => string;
  /** "12.345 km" for a distance in kilometres. */
  distance: (km: number) => string;
  /** A share as a whole percentage: 0.153 is "15%". */
  percent: (ratio: number) => string;
  /** A number with at most one decimal: 3.42 is "3.4" ("3,4" in Portuguese). */
  decimal: (value: number) => string;
  /** A change as a signed whole percentage: 0.12 is "+12%", -0.08 is "-8%", 0 is "0%". */
  change: (ratio: number) => string;
  /** Litres or gallons for fuel: the one chosen in Settings, or the phone's region's. */
  volumeUnit: VolumeUnit;
  /** "40,5 L" for a volume in litres. */
  volume: (liters: number) => string;
  /** A typed volume in the chosen unit, as litres; undefined if it isn't a number. */
  parseVolume: (typed: string) => number | undefined;
  /** A volume in litres as text for an input in the chosen unit. */
  volumeToInput: (liters: number | undefined) => string;
  /** A fuel consumption in kilometres per litre as the number shown in the chosen units and style (for charts). */
  economyNumber: (kmPerLiter: number) => number;
  /** The unit that number is in: "km/l", "mpg", "L/100 km". */
  economyUnit: string;
  /** A fuel consumption in kilometres per litre, in the chosen units and style: "9,8 km/l", "23.1 mpg", "10,2 L/100 km". */
  economy: (kmPerLiter: number) => string;
  /** A cost per kilometre as the cost of one of the chosen distance unit: "R$ 0,62" a kilometre is "R$ 1,00" a mile. */
  moneyPerDistance: (perKm: number) => string;
  /** A price per litre as the price of one of the chosen volume unit, to the pump's three decimals: "R$ 5,899". */
  moneyPerVolume: (perLiter: number) => string;
  /** A typed odometer or distance in the chosen unit, as kilometres; undefined if it isn't a number. */
  parseDistance: (typed: string) => number | undefined;
  /** A distance in kilometres as text for an input in the chosen unit. */
  distanceToInput: (km: number | undefined) => string;
}

/** Dates and money written the way the app's language and currency setting say. */
export function useFormat(): Format {
  const { i18n, t } = useTranslation();
  const language = isAppLanguage(i18n.language) ? i18n.language : "en-US";
  const { currency, distanceUnit, volumeUnit, economyStyle } = useFormatSettings();
  const decimal = (value: number) => new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(value);
  return {
    language,
    currency,
    money: (amount) => formatMoney(amount, currency, language),
    roughMoney: (amount) => formatMoney(amount, currency, language, 0),
    day: (day) => formatDay(day, language),
    currencySymbol: currencySymbol(currency, language),
    distanceUnit,
    month: (month, options) =>
      new Intl.DateTimeFormat(language, { ...options, timeZone: "UTC" }).format(new Date(month + "-01T00:00:00Z")).replace(/\.$/, ""),
    distance: (km) => formatDistance(km, distanceUnit, language),
    percent: (ratio) => new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0 }).format(ratio),
    decimal,
    change: (ratio) =>
      new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" }).format(ratio),
    volumeUnit,
    volume: (liters) => formatVolume(liters, volumeUnit, language),
    parseVolume: (typed) => parseVolume(typed, volumeUnit, language),
    volumeToInput: (liters) =>
      liters === undefined ? "" : amountToInput(Math.round(fromLiters(liters, volumeUnit) * 1000) / 1000, language),
    economyUnit: t(`units.economy.${economyStyle}.${distanceUnit}.${volumeUnit}`, { value: "" }).trim(),
    economyNumber: (kmPerLiter) => economyValue(kmPerLiter, distanceUnit, volumeUnit, economyStyle),
    economy: (kmPerLiter) =>
      t(`units.economy.${economyStyle}.${distanceUnit}.${volumeUnit}`, {
        value: decimal(economyValue(kmPerLiter, distanceUnit, volumeUnit, economyStyle)),
      }),
    moneyPerDistance: (perKm) => formatMoney(perKm * toKm(1, distanceUnit), currency, language),
    moneyPerVolume: (perLiter) => formatMoney(perLiter * toLiters(1, volumeUnit), currency, language, 3),
    parseDistance: (typed) => {
      const value = parseAmount(typed, language);
      return value === undefined ? undefined : toKm(value, distanceUnit);
    },
    distanceToInput: (km) => (km === undefined ? "" : amountToInput(Math.round(fromKm(km, distanceUnit)), language)),
  };
}
