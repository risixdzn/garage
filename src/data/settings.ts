import { useLiveQuery } from "dexie-react-hooks";
import { isCurrency } from "@/domain/currencies";
import { isDistanceUnit, type DistanceUnit } from "@/domain/distance";
import { isEconomyStyle, type EconomyStyle } from "@/domain/fuel";
import { isVolumeUnit, type VolumeUnit } from "@/domain/volume";
import { isAppLanguage, type LanguageSetting } from "@/i18n/languages";
import { db } from "./db";

// Settings are rows of (key, value). A missing row means "automatic".
const CURRENCY = "currency";
const LANGUAGE = "language";
const DISTANCE_UNIT = "distanceUnit";
const MONTHLY_BUDGET = "monthlyBudget";
const VOLUME_UNIT = "volumeUnit";
const ECONOMY_STYLE = "economyStyle";

/** Stores a choice, or takes it away when there is none. (In a transaction with `deleted`, where what is taken away is noted.) */
function choose(key: string, value: string | undefined, d: typeof db): Promise<void> {
  return d.transaction("rw", d.settings, d.deleted, async () => {
    if (value === undefined) await d.settings.delete(key);
    else await d.settings.put({ key, value });
  });
}

/** Pass undefined to go back to the automatic currency. */
export function setCurrency(code: string | undefined, d = db): Promise<void> {
  return choose(CURRENCY, code || undefined, d);
}

/** The currency chosen in Settings, or undefined when it is automatic. */
export function useChosenCurrency(): string | undefined {
  const stored = useLiveQuery(() => db.settings.get(CURRENCY), []);
  return stored && isCurrency(stored.value) ? stored.value : undefined;
}

/** Pass undefined to go back to the automatic unit. */
export function setDistanceUnit(unit: DistanceUnit | undefined, d = db): Promise<void> {
  return choose(DISTANCE_UNIT, unit, d);
}

/** The distance unit chosen in Settings, or undefined when it is automatic. */
export function useChosenDistanceUnit(): DistanceUnit | undefined {
  const stored = useLiveQuery(() => db.settings.get(DISTANCE_UNIT), []);
  return stored && isDistanceUnit(stored.value) ? stored.value : undefined;
}

/** Pass undefined to go back to the automatic unit. */
export function setVolumeUnit(unit: VolumeUnit | undefined, d = db): Promise<void> {
  return choose(VOLUME_UNIT, unit, d);
}

/** The fuel volume unit chosen in Settings, or undefined when it is automatic. */
export function useChosenVolumeUnit(): VolumeUnit | undefined {
  const stored = useLiveQuery(() => db.settings.get(VOLUME_UNIT), []);
  return stored && isVolumeUnit(stored.value) ? stored.value : undefined;
}

/** Pass undefined to go back to the automatic way of writing fuel consumption. */
export function setEconomyStyle(style: EconomyStyle | undefined, d = db): Promise<void> {
  return choose(ECONOMY_STYLE, style, d);
}

/** The way of writing fuel consumption chosen in Settings, or undefined when it is automatic. */
export function useChosenEconomyStyle(): EconomyStyle | undefined {
  const stored = useLiveQuery(() => db.settings.get(ECONOMY_STYLE), []);
  return stored && isEconomyStyle(stored.value) ? stored.value : undefined;
}

/** How amounts, distances and fuel are written, where Settings says so; a missing one is automatic. */
export interface ChosenUnits {
  currency?: string;
  distanceUnit?: DistanceUnit;
  volumeUnit?: VolumeUnit;
  economyStyle?: EconomyStyle;
}

/** Everything Settings chose about units, read together and kept up to date; undefined while loading. */
export function useChosenUnits(): ChosenUnits | undefined {
  return useLiveQuery(async () => {
    const [currency, distance, volume, economy] = await db.settings.bulkGet([CURRENCY, DISTANCE_UNIT, VOLUME_UNIT, ECONOMY_STYLE]);
    return {
      currency: currency && isCurrency(currency.value) ? currency.value : undefined,
      distanceUnit: distance && isDistanceUnit(distance.value) ? distance.value : undefined,
      volumeUnit: volume && isVolumeUnit(volume.value) ? volume.value : undefined,
      economyStyle: economy && isEconomyStyle(economy.value) ? economy.value : undefined,
    };
  }, []);
}

/** The garage's budget per month for its modifications; undefined takes it away. */
export function setMonthlyBudget(amount: number | undefined, d = db): Promise<void> {
  return choose(MONTHLY_BUDGET, amount === undefined ? undefined : String(amount), d);
}

/** The monthly budget: a number, null when none is set, undefined while loading. */
export function useMonthlyBudget(): number | null | undefined {
  return useLiveQuery(async () => {
    const stored = await db.settings.get(MONTHLY_BUDGET);
    const amount = stored ? Number(stored.value) : 0;
    return amount > 0 ? amount : null;
  }, []);
}

export function setLanguage(setting: LanguageSetting, d = db): Promise<void> {
  return choose(LANGUAGE, setting === "automatic" ? undefined : setting, d);
}

/** The language setting as stored now. For starting the app in the right language before anything is drawn. */
export async function readLanguageSetting(d = db): Promise<LanguageSetting> {
  const stored = await d.settings.get(LANGUAGE);
  return stored && isAppLanguage(stored.value) ? stored.value : "automatic";
}

/** The language setting, kept up to date; undefined while loading. */
export function useLanguageSetting(): LanguageSetting | undefined {
  return useLiveQuery(() => readLanguageSetting(), []);
}
