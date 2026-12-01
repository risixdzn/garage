import { useTranslation } from "react-i18next";
import type { SpentOn } from "@/domain/expenses";

/** What money was spent on, by name: a modification's category, or a kind of running cost. */
export function useSpentOnName(): (on: SpentOn) => string {
  const { t } = useTranslation();
  return (on) => (on.kind === "cost" ? t(`costType.${on.type}`) : on.name || t("expenses.uncategorized"));
}
