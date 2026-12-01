import { useTranslation } from "react-i18next";
import { paths } from "@/app/router";
import { TipList } from "@/components/TipList";
import type { Mod } from "@/domain/mod";
import { suggestions, type CarSignals } from "@/domain/overview";
import { modOf, useSuggestionText } from "./suggestion-text";

/**
 * What a car's numbers suggest doing next, the most pressing first; nothing
 * when there is nothing. A line opens what it is about: the modification, the
 * form to log a reading, or the mileage tab.
 */
export function CarSuggestions(props: { carId: number; signals: CarSignals; onOpen: (mod: Mod) => void; onLog: () => void }) {
  const { t } = useTranslation();
  const text = useSuggestionText();
  const items = suggestions(props.signals).map((suggestion) => {
    const mod = modOf(suggestion);
    return {
      key: suggestion.kind,
      text: text(suggestion),
      href: suggestion.kind === "service" || suggestion.kind === "firstService" ? paths.mileage(props.carId) : undefined,
      onPick: mod ? () => props.onOpen(mod) : suggestion.kind === "reading" || suggestion.kind === "firstReading" ? props.onLog : undefined,
    };
  });
  if (items.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-semibold">{t("overview.suggestionsTitle")}</h2>
      <TipList items={items} />
    </section>
  );
}
