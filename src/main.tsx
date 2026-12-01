import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { App } from "./app/App";
import { ErrorBoundary } from "./app/ErrorBoundary";
import { readLanguageSetting } from "./data/settings";
import { phoneLocale } from "./domain/locale";
import { initI18n } from "./i18n";
import { resolveLanguage, type LanguageSetting } from "./i18n/languages";
import { trackKeyboardInset } from "./lib/keyboard-inset";
import "./styles.css";

registerSW({ immediate: true });

// Ask the browser to keep our data even when the device runs low on space.
navigator.storage?.persist?.().catch(() => {});

trackKeyboardInset();

const SETTING_WAIT_MS = 1500;

/**
 * The stored language setting, or "automatic" if the database can't be read or
 * takes too long. A broken database then shows the error screen in the phone's
 * language; a merely slow one (say, a first launch after an update) starts in the
 * phone's language and switches as soon as the setting is read.
 */
function languageSettingForStart(): Promise<LanguageSetting> {
  const fallback = new Promise<LanguageSetting>((resolve) => setTimeout(() => resolve("automatic"), SETTING_WAIT_MS));
  return Promise.race([readLanguageSetting().catch((): LanguageSetting => "automatic"), fallback]);
}

/** Starts in the chosen language, so the first screen is never drawn in the other one. */
async function start(): Promise<void> {
  await initI18n(resolveLanguage(await languageSettingForStart(), phoneLocale()));

  const root = document.getElementById("root");
  if (!root) throw new Error('index.html has no element with id "root"');
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}

void start();
