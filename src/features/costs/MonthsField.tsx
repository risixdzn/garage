import { useTranslation } from "react-i18next";
import { Field } from "@/components/ui/field";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { PRESETS, applyPreset, presetOf, toggleMonth, type CostFormState } from "./cost-form";

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const chip = (on: boolean) =>
  cn(
    "inline-flex items-center justify-center rounded-full border text-xs font-medium transition-colors touch-manipulation",
    on ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent",
  );

/** The months a recurring cost is paid in: quick choices counted from the first payment, and a chip for each month. */
export function MonthsField(props: { form: CostFormState; update: (apply: (form: CostFormState) => CostFormState) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const preset = presetOf(props.form);
  return (
    <Field label={t("costs.form.months")} description={t("costs.form.monthsHint")}>
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((each) => (
          <button
            key={each}
            type="button"
            aria-pressed={each === preset}
            onClick={() => props.update((form) => applyPreset(form, each))}
            className={cn("h-8 px-3", chip(each === preset))}
          >
            {t(`costs.form.preset.${each}`)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {MONTHS.map((month) => {
          const on = props.form.months.includes(month);
          return (
            <button
              key={month}
              type="button"
              aria-pressed={on}
              aria-label={format.month(monthKey(month), { month: "long" })}
              onClick={() => props.update((form) => toggleMonth(form, month))}
              className={cn("h-9 capitalize", chip(on))}
            >
              {format.month(monthKey(month), { month: "short" })}
            </button>
          );
        })}
      </div>
    </Field>
  );
}

/** Any year does: only the month's name is shown. */
const monthKey = (month: number) => "2000-" + String(month).padStart(2, "0");
