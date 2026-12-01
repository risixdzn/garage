import { Target } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { BudgetBar } from "@/components/BudgetBar";
import { Button } from "@/components/ui/button";
import type { ExpenseSummary, Period } from "@/domain/expenses";
import { useFormat } from "@/i18n/use-format";
import { usePeriodName } from "./use-period-name";

/** The garage's monthly budget against the period's money, or the way to set one. */
export function BudgetCard(props: { monthly?: number; summary: ExpenseSummary; period: Period; underWay: boolean; onEdit: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const periodName = usePeriodName();
  const { budget, total } = props.summary;
  if (props.monthly === undefined) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-dashed p-4">
        <Target className="h-5 w-5 shrink-0" />
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">{t("expenses.budget.none")}</p>
        <Button variant="outline" size="sm" className="shrink-0" onClick={props.onEdit}>
          {t("expenses.budget.set")}
        </Button>
      </div>
    );
  }
  const values = { period: periodName(props.period) };
  return (
    <div className="space-y-2 rounded-lg border p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <Target className="h-4 w-4 shrink-0" />
          <span className="min-w-0">{t("expenses.budget.perMonth", { amount: format.money(props.monthly) })}</span>
        </p>
        <Button variant="ghost" size="sm" className="-mr-2 shrink-0" onClick={props.onEdit}>
          {t("expenses.budget.change")}
        </Button>
      </div>
      {budget !== undefined && (
        <>
          <BudgetBar spent={total} budget={budget} />
          <p className="text-xs text-muted-foreground">
            {total > budget
              ? t("expenses.budget.overIn", { ...values, amount: format.money(total - budget) })
              : t(props.underWay ? "expenses.budget.leftIn" : "expenses.budget.underIn", {
                  ...values,
                  amount: format.money(budget - total),
                })}
          </p>
        </>
      )}
    </div>
  );
}
