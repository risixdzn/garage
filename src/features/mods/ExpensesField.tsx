import { X } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import { Suggestions } from "@/components/ui/suggestions";
import { suggest } from "@/domain/terms";
import { useFormat } from "@/i18n/use-format";
import { addExpenseIdea, expensesTotal, removeExpense, updateExpense, type ModFormFieldProps } from "./mod-form";

/** One line per cost — label and amount — with the running total and the first few of `labels` to tap. */
export function ExpensesField({ form, update, labels }: ModFormFieldProps & { labels: readonly string[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const total = expensesTotal(form, format.language);
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between">
        <Label>{t("modForm.expenses")}</Label>
        {total > 0 && (
          <span className="text-sm font-medium tabular-nums">{t("modForm.expensesTotal", { total: format.money(total) })}</span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t("modForm.expensesHint")}</p>
      <div className="mt-1 grid gap-2">
        {form.expenses.map((row, i) => (
          <div className="flex items-center gap-1.5" key={row.key}>
            <Input
              value={row.label}
              onChange={(e) => update((current) => updateExpense(current, row.key, { label: e.target.value }))}
              placeholder={t("modForm.expenseLabelPlaceholder")}
              aria-label={t("modForm.expenseLabel", { n: String(i + 1) })}
              className="min-w-0 flex-1"
            />
            <MoneyInput
              symbol={format.currencySymbol}
              value={row.amount}
              onChange={(e) => update((current) => updateExpense(current, row.key, { amount: e.target.value }))}
              placeholder="0"
              aria-label={t("modForm.expenseAmount", { n: String(i + 1) })}
              className="w-[8.5rem] shrink-0"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="w-9 shrink-0"
              aria-label={t("modForm.removeExpense", { n: String(i + 1) })}
              onClick={() => update((current) => removeExpense(current, row.key))}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
      <Suggestions
        options={suggest(labels, "")}
        onPick={(label) => update((current) => addExpenseIdea(current, label))}
        prefix="+ "
        className="mt-1"
      />
    </div>
  );
}
