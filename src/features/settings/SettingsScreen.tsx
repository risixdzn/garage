import { useState } from "react";
import { AppWindow, Coins, GasPump, Gauge, HardDrives, ListBullets, Translate, X } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { allowBadge, badgeSupport } from "@/app/attention-badge";
import { Screen, ScreenHeader } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { useCarCount } from "@/data/cars";
import { useModCount } from "@/data/mods";
import { useAllPhotos } from "@/data/photos";
import { forgetTerm, useTerms } from "@/data/terms";
import {
  setCurrency,
  setDistanceUnit,
  setEconomyStyle,
  setLanguage,
  setVolumeUnit,
  useChosenCurrency,
  useChosenDistanceUnit,
  useChosenEconomyStyle,
  useChosenVolumeUnit,
  useLanguageSetting,
} from "@/data/settings";
import { CURRENCIES, currencyForLocale } from "@/domain/currencies";
import { DISTANCE_UNITS, isDistanceUnit, unitForLocale } from "@/domain/distance";
import { ECONOMY_STYLES, economyStyleForLocale, isEconomyStyle } from "@/domain/fuel";
import { phoneLocale } from "@/domain/locale";
import { currencyName } from "@/domain/money";
import { photoBytes } from "@/domain/photo";
import { TERM_KINDS } from "@/domain/terms";
import { VOLUME_UNITS, isVolumeUnit, volumeUnitForLocale } from "@/domain/volume";
import { TakeoutCard } from "@/features/takeout/TakeoutCard";
import { LANGUAGE_NAMES, LANGUAGES, isAppLanguage, languageForLocale } from "@/i18n/languages";
import { useFormat } from "@/i18n/use-format";
import { alertFailure } from "@/lib/alert-failure";

/** A consumption to show how the chosen units write one. */
const EXAMPLE_KM_PER_LITER = 10;

export function SettingsScreen() {
  const { t } = useTranslation();
  return (
    <Screen>
      <ScreenHeader title={t("settings.title")} description={t("settings.description")} />
      <div className="grid grid-cols-1 gap-3">
        <TakeoutCard />
        <LanguageCard />
        <CurrencyCard />
        <DistanceCard />
        <FuelCard />
        <BadgeCard />
        <ListsCard />
        <DataCard />
      </div>
    </Screen>
  );
}

function LanguageCard() {
  const { t } = useTranslation();
  const setting = useLanguageSetting() ?? "automatic";
  const automatic = LANGUAGE_NAMES[languageForLocale(phoneLocale())];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Translate className="h-5 w-5" /> {t("settings.language.title")}
        </CardTitle>
        <CardDescription>{t("settings.language.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Field id="language" label={t("settings.language.label")} description={t("settings.language.hint")}>
          {/* the empty value means "Automatic" */}
          <NativeSelect
            id="language"
            value={setting === "automatic" ? "" : setting}
            onChange={(e) => {
              const chosen = e.target.value;
              setLanguage(isAppLanguage(chosen) ? chosen : "automatic").catch(alertFailure(t("settings.language.changeFailed")));
            }}
          >
            <option value="">{t("settings.language.automatic", { language: automatic })}</option>
            {LANGUAGES.map((language) => (
              <option key={language} value={language}>
                {LANGUAGE_NAMES[language]}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </CardContent>
    </Card>
  );
}

/** Every currency the app offers, by name in `language`. */
function currencyOptions(language: string): { code: string; name: string }[] {
  return CURRENCIES.map((code) => ({ code, name: currencyName(code, language) })).sort((a, b) => a.name.localeCompare(b.name, language));
}

function CurrencyCard() {
  const { t } = useTranslation();
  const format = useFormat();
  const chosen = useChosenCurrency();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Coins className="h-5 w-5" /> {t("settings.currency.title")}
        </CardTitle>
        <CardDescription>{t("settings.currency.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Field
          id="currency"
          label={t("settings.currency.label")}
          description={t("settings.currency.hint", { example: format.money(1234.5) })}
        >
          {/* the empty value means "Automatic" */}
          <NativeSelect
            id="currency"
            value={chosen ?? ""}
            onChange={(e) => {
              setCurrency(e.target.value || undefined).catch(alertFailure(t("settings.currency.changeFailed")));
            }}
          >
            <option value="">{t("settings.currency.automatic", { code: currencyForLocale(phoneLocale()) })}</option>
            {currencyOptions(format.language).map((option) => (
              <option key={option.code} value={option.code}>
                {option.name} ({option.code})
              </option>
            ))}
          </NativeSelect>
        </Field>
      </CardContent>
    </Card>
  );
}

/** "340 KB" or "12.5 MB", the way the language writes numbers. */
function formatBytes(bytes: number, locale: string): string {
  if (bytes < 1_000_000) return Math.round(bytes / 1000).toLocaleString(locale) + " KB";
  return (bytes / 1_000_000).toLocaleString(locale, { maximumFractionDigits: 1 }) + " MB";
}

function DistanceCard() {
  const { t } = useTranslation();
  const chosen = useChosenDistanceUnit();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Gauge className="h-5 w-5" /> {t("settings.distance.title")}
        </CardTitle>
        <CardDescription>{t("settings.distance.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Field id="distance-unit" label={t("settings.distance.label")} description={t("settings.distance.hint")}>
          {/* the empty value means "Automatic" */}
          <NativeSelect
            id="distance-unit"
            value={chosen ?? ""}
            onChange={(e) => {
              const unit = e.target.value;
              setDistanceUnit(isDistanceUnit(unit) ? unit : undefined).catch(alertFailure(t("settings.distance.changeFailed")));
            }}
          >
            <option value="">{t("settings.distance.automatic", { unit: unitForLocale(phoneLocale()) })}</option>
            {DISTANCE_UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {t(`settings.distance.${unit}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </CardContent>
    </Card>
  );
}

function FuelCard() {
  const { t } = useTranslation();
  const volume = useChosenVolumeUnit();
  const style = useChosenEconomyStyle();
  const format = useFormat();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <GasPump className="h-5 w-5" /> {t("settings.fuel.title")}
        </CardTitle>
        <CardDescription>{t("settings.fuel.description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4">
        <Field id="volume-unit" label={t("settings.fuel.volumeLabel")}>
          {/* the empty value means "Automatic" */}
          <NativeSelect
            id="volume-unit"
            value={volume ?? ""}
            onChange={(e) => {
              const unit = e.target.value;
              setVolumeUnit(isVolumeUnit(unit) ? unit : undefined).catch(alertFailure(t("settings.fuel.changeFailed")));
            }}
          >
            <option value="">
              {t("settings.fuel.automatic", { choice: t(`settings.fuel.volume.${volumeUnitForLocale(phoneLocale())}`) })}
            </option>
            {VOLUME_UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {t(`settings.fuel.volume.${unit}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field
          id="economy-style"
          label={t("settings.fuel.economyLabel")}
          description={t("settings.fuel.hint", { example: format.economy(EXAMPLE_KM_PER_LITER) })}
        >
          <NativeSelect
            id="economy-style"
            value={style ?? ""}
            onChange={(e) => {
              const chosen = e.target.value;
              setEconomyStyle(isEconomyStyle(chosen) ? chosen : undefined).catch(alertFailure(t("settings.fuel.changeFailed")));
            }}
          >
            <option value="">
              {t("settings.fuel.automatic", { choice: t(`settings.fuel.economy.${economyStyleForLocale(phoneLocale())}`) })}
            </option>
            {ECONOMY_STYLES.map((each) => (
              <option key={each} value={each}>
                {t(`settings.fuel.economy.${each}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </CardContent>
    </Card>
  );
}

function BadgeCard() {
  const { t } = useTranslation();
  const [support, setSupport] = useState(badgeSupport);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AppWindow className="h-5 w-5" /> {t("settings.badge.title")}
        </CardTitle>
        <CardDescription>{t("settings.badge.description")}</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        {support === "ask" ? (
          <Button variant="outline" size="sm" onClick={() => void allowBadge().then(setSupport)}>
            {t("settings.badge.enable")}
          </Button>
        ) : (
          <p>{t(`settings.badge.${support}`)}</p>
        )}
      </CardContent>
    </Card>
  );
}

/** The names remembered from forms, list by list, each with a button to stop suggesting it. */
function ListsCard() {
  const { t } = useTranslation();
  const terms = useTerms();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListBullets className="h-5 w-5" /> {t("settings.lists.title")}
        </CardTitle>
        <CardDescription>{t("settings.lists.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm text-muted-foreground">
        {TERM_KINDS.map((kind) => {
          const ofKind = terms.filter((term) => term.kind === kind);
          if (ofKind.length === 0) return null;
          return (
            <div key={kind} className="space-y-2">
              <h3 className="text-sm font-medium text-foreground">{t(`settings.lists.kinds.${kind}`)}</h3>
              <ul className="flex flex-wrap gap-1.5">
                {ofKind.map((term) => (
                  <li key={term.id} className="flex max-w-full items-center rounded-full border pl-3 text-xs font-medium text-foreground">
                    <span className="min-w-0 truncate">{term.name}</span>
                    <button
                      type="button"
                      onClick={() => void forgetTerm(term.id).catch(alertFailure(t("settings.lists.removeFailed")))}
                      aria-label={t("settings.lists.remove", { name: term.name })}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground touch-manipulation hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <p>{terms.length > 0 ? t("settings.lists.hint") : t("settings.lists.empty")}</p>
      </CardContent>
    </Card>
  );
}

function DataCard() {
  const { t } = useTranslation();
  const format = useFormat();
  const cars = useCarCount() ?? 0;
  const mods = useModCount() ?? 0;
  const photos = useAllPhotos() ?? [];
  const size = formatBytes(photoBytes(photos), format.language);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <HardDrives className="h-5 w-5" /> {t("settings.data.title")}
        </CardTitle>
        <CardDescription>{t("settings.data.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-1 text-sm text-muted-foreground">
        <p>
          {t("settings.data.stored", { cars: t("settings.data.cars", { count: cars }), mods: t("settings.data.mods", { count: mods }) })}
        </p>
        <p>{t("photos.storage", { photos: t("photos.count", { count: photos.length }), size })}</p>
      </CardContent>
    </Card>
  );
}
