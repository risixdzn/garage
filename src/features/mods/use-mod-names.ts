import { useTranslation } from "react-i18next";
import { useTerms } from "@/data/terms";
import { namesByKind, type ModNames } from "@/domain/terms";

/**
 * The names a modification's fields offer and are spelled by: the ones saved so
 * far, the most recently used first, then the app's own ideas.
 */
export function useModNames(): ModNames {
  const { t } = useTranslation();
  const saved = namesByKind(useTerms());
  return {
    ...saved,
    category: [...saved.category, ...t("modForm.categoryIdeas", { returnObjects: true })],
    expenseLabel: [...saved.expenseLabel, ...t("modForm.expenseIdeas", { returnObjects: true })],
  };
}
