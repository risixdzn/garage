import { CaretRight } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { paths } from "@/app/router";
import { BudgetBar } from "@/components/BudgetBar";
import { useFormat } from "@/i18n/use-format";

/**
 * The month's money at a glance: what went into the cars so far and, with a
 * monthly `budget`, how much of it that is. The whole card leads to the expenses.
 */
export function ThisMonth(props: { spent: number; budget: number | null }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { spent, budget } = props;
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-semibold">{t("garage.month.title")}</h2>
      <a
        href={paths.expenses()}
        className="block space-y-3 rounded-lg border p-4 transition-colors active:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0">
            <span className="block font-display text-2xl font-semibold tabular-nums [overflow-wrap:anywhere]">{format.money(spent)}</span>
            <span className="block text-sm text-muted-foreground">
              {budget === null ? t("garage.month.spent") : t("garage.month.ofBudget", { budget: format.money(budget) })}
            </span>
          </p>
          <CaretRight className="h-5 w-5 shrink-0 text-muted-foreground" />
        </div>
        {budget !== null && (
          <>
            <BudgetBar spent={spent} budget={budget} />
            <p className="text-xs text-muted-foreground">
              {spent > budget
                ? t("garage.month.over", { amount: format.money(spent - budget) })
                : t("garage.month.left", { amount: format.money(budget - spent) })}
            </p>
          </>
        )}
      </a>
    </section>
  );
}
