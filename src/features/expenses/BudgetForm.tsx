import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormSheet } from "@/components/FormSheet";
import { Field } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { useSheet } from "@/components/ui/use-sheet";
import { setMonthlyBudget } from "@/data/settings";
import { amountToInput } from "@/domain/money";
import { problem, problemText, type Problem } from "@/i18n/problem";
import { useFormat } from "@/i18n/use-format";
import { useSubmitOnce } from "@/lib/use-submit-once";
import { toMonthlyBudget } from "./budget-form";

/** Sets how much the garage means to spend on its cars each month; an empty field takes the budget away. */
export function BudgetForm(props: { budget?: number; onClose: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const sheet = useSheet(props.onClose);
  const { submitting, submit } = useSubmitOnce();
  const [typed, setTyped] = useState(() => amountToInput(props.budget, format.language));
  const [error, setError] = useState<Problem | null>(null);

  function save(event: FormEvent) {
    event.preventDefault();
    const result = toMonthlyBudget(typed, format.language);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    submit(async () => {
      await setMonthlyBudget(result.value);
      sheet.close();
    }).catch(() => setError(problem("expenses.budget.errors.saveFailed")));
  }

  return (
    <FormSheet
      sheet={sheet}
      title={t("expenses.budget.formTitle")}
      description={t("expenses.budget.formDescription")}
      editing={props.budget !== undefined}
      onSubmit={save}
      error={error ? problemText(t, error) : ""}
      submitLabel={t("expenses.budget.save")}
      submitting={submitting}
    >
      <Field id="budget" label={t("expenses.budget.label")} description={t("expenses.budget.hint")}>
        <MoneyInput id="budget" symbol={format.currencySymbol} value={typed} onChange={(e) => setTyped(e.target.value)} />
      </Field>
    </FormSheet>
  );
}
