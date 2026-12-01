// The languages the app is written in, and how "Automatic" picks one.

export const LANGUAGES = ["en-US", "pt-BR"] as const;
export type AppLanguage = (typeof LANGUAGES)[number];

/** What the language setting can hold: a language, or "automatic" to follow the phone. */
export type LanguageSetting = AppLanguage | "automatic";

/** Each language's name, written in that language, as the language picker shows it. */
export const LANGUAGE_NAMES: Record<AppLanguage, string> = {
  "en-US": "English (US)",
  "pt-BR": "Português (Brasil)",
};

export function isAppLanguage(value: unknown): value is AppLanguage {
  return LANGUAGES.includes(value as AppLanguage);
}

/** Portuguese of any country gets Brazilian Portuguese; every other language gets American English. */
export function languageForLocale(locale: string): AppLanguage {
  return locale.toLowerCase().startsWith("pt") ? "pt-BR" : "en-US";
}

/** The language to show for a setting, given the phone's language. */
export function resolveLanguage(setting: LanguageSetting, phoneLocale: string): AppLanguage {
  return setting === "automatic" ? languageForLocale(phoneLocale) : setting;
}
