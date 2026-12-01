import { useTranslation } from "react-i18next";
import { modTotal, type Mod } from "@/domain/mod";
import type { Suggestion } from "@/domain/overview";
import { useFormat } from "@/i18n/use-format";

/** What a suggestion says, in the app's language. */
export function useSuggestionText(): (suggestion: Suggestion) => string {
  const { t } = useTranslation();
  const format = useFormat();
  return (suggestion) => {
    switch (suggestion.kind) {
      case "service": {
        if (suggestion.state === "overdue") return t("overview.suggestion.serviceOverdue");
        const { outlook } = suggestion;
        const when =
          outlook.kmLeft !== undefined && outlook.kmLeft >= 0
            ? t("service.left", { distance: format.distance(outlook.kmLeft) })
            : outlook.planBy
              ? t("service.dueBy", { date: format.day(outlook.planBy) })
              : t("service.dueNow");
        return t("overview.suggestion.serviceSoon", { when });
      }
      case "reading":
        return t("overview.suggestion.reading", { days: suggestion.daysSince });
      case "waiting": {
        const { mod, need, toDo } = suggestion.waiting;
        const names = { need: need.name, mod: mod.name };
        return toDo === "buy" ? t("overview.suggestion.waitingBuy", names) : t("overview.suggestion.waitingInstall", names);
      }
      case "onShelf":
        return t("overview.suggestion.onShelf", { count: suggestion.mods.length, cost: format.money(suggestion.cost) });
      case "nextUp": {
        const { mod } = suggestion;
        const priority = t(`priority.${mod.priority}.label`).toLocaleLowerCase(format.language);
        const cost = modTotal(mod);
        return cost > 0
          ? t("overview.suggestion.nextUp", { mod: mod.name, cost: format.money(cost), priority })
          : t("overview.suggestion.nextUpFree", { mod: mod.name, priority });
      }
      case "firstReading":
        return t("overview.suggestion.firstReading");
      case "firstService":
        return t("overview.suggestion.firstService");
    }
  };
}

/** The modification a suggestion is about, if it is about one: a tap opens it. */
export function modOf(suggestion: Suggestion): Mod | undefined {
  if (suggestion.kind === "waiting") return suggestion.waiting.need;
  if (suggestion.kind === "onShelf") return suggestion.mods[0];
  if (suggestion.kind === "nextUp") return suggestion.mod;
  return undefined;
}
