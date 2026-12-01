import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormSheet } from "@/components/FormSheet";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { useSheet } from "@/components/ui/use-sheet";
import { settleDue } from "@/data/costs";
import type { Cost, Recurring, Settlement } from "@/domain/costs";
import { problem, problemText, type Problem } from "@/i18n/problem";
import { useFormat } from "@/i18n/use-format";
import { useSubmitOnce } from "@/lib/use-submit-once";
import { initialPaymentForm, toPayment, type PaymentFormState } from "./cost-form";

/**
 * One payment of a recurring cost, the one due on `due`: it counts by itself
 * as scheduled, and here it can be changed (another amount or day) or marked as
 * not made. `stored` is what was saved for it before, if anything.
 */
export function DueSheet(props: { recurring: Recurring; due: string; stored?: Cost; onEditRecurring: () => void; onClose: () => void }) {
  const { recurring, due, stored } = props;
  const { t } = useTranslation();
  const format = useFormat();
  const sheet = useSheet(props.onClose);
  const { submitting, submit } = useSubmitOnce();
  const [form, setForm] = useState<PaymentFormState>(() => initialPaymentForm(recurring, due, stored, format.language));
  const [error, setError] = useState<Problem | null>(null);
  const set = (change: Partial<PaymentFormState>) => setForm((current) => ({ ...current, ...change }));
  const skipped = stored?.skipped === true;

  function settle(settlement: Settlement) {
    submit(async () => {
      await settleDue(recurring, due, settlement);
      sheet.close();
    }).catch(() => setError(problem("costs.errors.saveFailed")));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const result = toPayment(form, format.language);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    settle(result.value);
  }

  return (
    <FormSheet
      sheet={sheet}
      title={t(`costType.${recurring.type}`)}
      description={t(stored ? "costs.payment.descriptionChanged" : "costs.payment.description", {
        day: format.day(due),
        amount: format.money(recurring.amount),
      })}
      editing
      onSubmit={save}
      error={error ? problemText(t, error) : ""}
      submitLabel={t("costs.payment.save")}
      submitting={submitting}
    >
      {skipped && <p className="text-sm text-muted-foreground">{t("costs.payment.skipped")}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field id="payment-amount" label={t("costs.payment.amount")}>
          <MoneyInput
            id="payment-amount"
            symbol={format.currencySymbol}
            value={form.amount}
            onChange={(e) => set({ amount: e.target.value })}
          />
        </Field>
        <Field id="payment-date" label={t("costs.payment.date")}>
          <DateInput id="payment-date" value={form.date} onChange={(e) => set({ date: e.target.value })} emptyText={t("common.addDate")} />
        </Field>
      </div>
      <Field id="payment-note" label={t("costs.payment.note")}>
        <Input
          id="payment-note"
          value={form.note}
          onChange={(e) => set({ note: e.target.value })}
          placeholder={t("costs.form.notePlaceholder")}
        />
      </Field>
      <div className="grid gap-2">
        {!skipped && (
          <Button type="button" variant="outline" disabled={submitting} onClick={() => settle("skipped")}>
            {t("costs.payment.notPaid")}
          </Button>
        )}
        <Button type="button" variant="link" size="sm" className="text-muted-foreground" onClick={props.onEditRecurring}>
          {t("costs.payment.editRecurring")}
        </Button>
      </div>
    </FormSheet>
  );
}
