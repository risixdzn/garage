import { useTranslation } from "react-i18next";
import type { Period } from "@/domain/expenses";
import { useFormat } from "@/i18n/use-format";

/** A period by name: "November 2026", "2026", "All time". */
export function usePeriodName(): (period: Period) => string {
  const { t } = useTranslation();
  const format = useFormat();
  return (period) => {
    if (period.kind === "month") return format.month(period.month, { month: "long", year: "numeric" });
    if (period.kind === "year") return period.year;
    return t("expenses.period.allName");
  };
}
