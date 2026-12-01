import { useTranslation } from "react-i18next";
import type { ModsOverview } from "@/domain/overview";
import { useFormat } from "@/i18n/use-format";

/**
 * The line under the "spent" tile: what the last twelve months cost, shown only
 * when it says something the total does not (some of it, but not all, is recent).
 */
export function useSpentHint(overview: Pick<ModsOverview, "spent" | "spentLately">): string | undefined {
  const { t } = useTranslation();
  const format = useFormat();
  const { spent, spentLately } = overview;
  if (spentLately <= 0 || spentLately >= spent) return undefined;
  return t("overview.spentLately", { amount: format.money(spentLately) });
}
