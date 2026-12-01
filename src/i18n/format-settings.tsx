import { createContext, useContext, type ReactNode } from "react";
import { useChosenUnits } from "@/data/settings";
import { currencyForLocale } from "@/domain/currencies";
import { unitForLocale, type DistanceUnit } from "@/domain/distance";
import { economyStyleForLocale, type EconomyStyle } from "@/domain/fuel";
import { phoneLocale } from "@/domain/locale";
import { volumeUnitForLocale, type VolumeUnit } from "@/domain/volume";

/** The currency and units everything is written in: what Settings chose, or what the phone's region uses. */
export interface FormatSettings {
  currency: string;
  distanceUnit: DistanceUnit;
  volumeUnit: VolumeUnit;
  economyStyle: EconomyStyle;
}

function automatic(): FormatSettings {
  const locale = phoneLocale();
  return {
    currency: currencyForLocale(locale),
    distanceUnit: unitForLocale(locale),
    volumeUnit: volumeUnitForLocale(locale),
    economyStyle: economyStyleForLocale(locale),
  };
}

const Settings = createContext<FormatSettings>(automatic());

/**
 * Reads the chosen currency and units once for the whole app and keeps them up
 * to date. Nothing inside is drawn until they are read, so no screen or form
 * ever starts in the automatic units and then switches.
 */
export function FormatSettingsProvider(props: { children: ReactNode }) {
  const chosen = useChosenUnits();
  if (!chosen) return null;
  const fallback = automatic();
  const settings: FormatSettings = {
    currency: chosen.currency || fallback.currency,
    distanceUnit: chosen.distanceUnit || fallback.distanceUnit,
    volumeUnit: chosen.volumeUnit || fallback.volumeUnit,
    economyStyle: chosen.economyStyle || fallback.economyStyle,
  };
  return <Settings.Provider value={settings}>{props.children}</Settings.Provider>;
}

export function useFormatSettings(): FormatSettings {
  return useContext(Settings);
}
