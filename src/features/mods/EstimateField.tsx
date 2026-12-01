import { useTranslation } from "react-i18next";
import { Field } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { versusEstimate } from "@/domain/mod";
import { parseAmount } from "@/domain/money";
import { useFormat } from "@/i18n/use-format";
import { expensesTotal, type ModFormFieldProps } from "./mod-form";

/** What the modification was expected to cost, shown once it is past Planned, and how the expenses compare with it. */
export function EstimateField({ form, update }: ModFormFieldProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const estimate = parseAmount(form.estimate, format.language);
  const actual = expensesTotal(form, format.language);
  return (
    <Field id="mod-estimate" label={t("modForm.estimate")} description={t("modForm.estimateHint")}>
      <MoneyInput
        id="mod-estimate"
        symbol={format.currencySymbol}
        value={form.estimate}
        onChange={(e) => update((current) => ({ ...current, estimate: e.target.value }))}
        placeholder="0"
        className="max-w-[14rem]"
      />
      {estimate !== undefined && estimate > 0 && actual > 0 && <Comparison actual={actual} estimate={estimate} />}
    </Field>
  );
}

function Comparison({ actual, estimate }: { actual: number; estimate: number }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { difference, ratio } = versusEstimate(actual, estimate);
  const values = { amount: format.money(Math.abs(difference)), change: format.change(ratio) };
  let text = t("modForm.estimateMet");
  if (difference > 0) text = t("modForm.estimateAbove", values);
  else if (difference < 0) text = t("modForm.estimateBelow", values);
  return <p className="text-sm font-medium tabular-nums">{text}</p>;
}
