import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { shieldTaps } from "@/components/ui/use-sheet";
import { openDatabase } from "@/data/db";
import { useLanguageSetting } from "@/data/settings";
import { phoneLocale } from "@/domain/locale";
import { switchLanguage } from "@/i18n";
import { FormatSettingsProvider } from "@/i18n/format-settings";
import { resolveLanguage } from "@/i18n/languages";
import { CarScreen } from "@/features/cars/CarScreen";
import { ExpensesScreen } from "@/features/expenses/ExpensesScreen";
import { GarageScreen } from "@/features/garage/GarageScreen";
import { QuickAdd } from "@/features/quick-add/QuickAdd";
import { SettingsScreen } from "@/features/settings/SettingsScreen";
import { BottomNav, type Tab } from "./BottomNav";
import { useAttentionBadge } from "./attention-badge";
import { useRoute, type Route } from "./router";

export function App() {
  const route = useRoute();
  const [adding, setAdding] = useState(false);
  const waiting = useDatabaseOrThrow();
  useLanguageFromSettings();
  useAttentionBadge();
  if (waiting) return <WaitingForOtherTabs />;
  return (
    <>
      <FormatSettingsProvider>
        {route.screen === "garage" && <GarageScreen />}
        {route.screen === "car" && <CarScreen key={route.carId} carId={route.carId} tab={route.tab} />}
        {route.screen === "expenses" && <ExpensesScreen carId={route.carId} tab={route.tab} />}
        {route.screen === "settings" && <SettingsScreen />}
        <QuickAdd open={adding} carInView={"carId" in route ? route.carId : undefined} onClose={() => setAdding(false)} />
      </FormatSettingsProvider>
      <BottomNav
        active={tabOf(route)}
        onAdd={() => {
          // the menu slides up under the thumb: a second tap on the "+" must not pick the row that lands there
          shieldTaps();
          setAdding(true);
        }}
      />
    </>
  );
}

/** The bottom bar's tab a screen belongs to: a car is in the garage. */
function tabOf(route: Route): Tab {
  if (route.screen === "expenses" || route.screen === "settings") return route.screen;
  return "garage";
}

/** Keeps the app's language in step with the language setting. */
function useLanguageFromSettings(): void {
  const setting = useLanguageSetting();
  useEffect(() => {
    if (setting === undefined) return; // still loading; the app started in the right language already
    void switchLanguage(resolveLanguage(setting, phoneLocale()));
  }, [setting]);
}

/**
 * If the database cannot be opened, hand the error to the error screen rather
 * than show an empty garage. Says whether opening is waiting for another tab
 * with an older version of the app to be closed; that ends by itself.
 */
function useDatabaseOrThrow(): boolean {
  const [error, setError] = useState<Error | null>(null);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    openDatabase(() => setWaiting(true))
      .then(() => setWaiting(false))
      .catch((e: unknown) => setError(e instanceof Error ? e : new Error(String(e))));
  }, []);
  if (error) throw error;
  return waiting;
}

/** Shown instead of an empty garage while an older version of the app, open in another tab, keeps the data to itself. */
function WaitingForOtherTabs() {
  const { t } = useTranslation();
  return (
    <main role="status" className="mx-auto flex min-h-dvh max-w-2xl flex-col items-start justify-center gap-3 px-6">
      <h1 className="font-display text-2xl font-bold">{t("otherTabs.title")}</h1>
      <p className="text-sm text-muted-foreground">{t("otherTabs.description")}</p>
    </main>
  );
}
