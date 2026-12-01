import { useTranslation } from "react-i18next";
import { useFormat } from "@/i18n/use-format";

/** How much of a budget is used, as a bar that fills up; full when it is spent or overspent. */
export function BudgetBar(props: { spent: number; budget: number }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { spent, budget } = props;
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-muted"
      role="img"
      aria-label={t("expenses.budget.used", { spent: format.money(spent), budget: format.money(budget) })}
    >
      <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (100 * Math.max(0, spent)) / budget)}%` }} />
    </div>
  );
}
