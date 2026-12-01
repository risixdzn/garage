import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { enUS, type Messages } from "./locales/en-US";
import { ptBR } from "./locales/pt-BR";
import { LANGUAGES, type AppLanguage } from "./languages";

/** Every language's texts. Leaving a language of LANGUAGES out fails the type check. */
export const resources = {
  "en-US": { translation: enUS },
  "pt-BR": { translation: ptBR },
} satisfies Record<AppLanguage, { translation: Messages }>;

/** Sets up translations in `language`. Call once, before the app is drawn. */
export async function initI18n(language: AppLanguage): Promise<void> {
  await i18n.use(initReactI18next).init({
    resources,
    lng: language,
    fallbackLng: "en-US",
    supportedLngs: [...LANGUAGES],
    // React already escapes what it renders
    interpolation: { escapeValue: false },
  });
  document.documentElement.lang = language;
}

/** Switches the whole app to `language`. */
export async function switchLanguage(language: AppLanguage): Promise<void> {
  if (i18n.language === language) return;
  await i18n.changeLanguage(language);
  document.documentElement.lang = language;
}

export { i18n };
