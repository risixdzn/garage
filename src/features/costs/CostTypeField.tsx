import { useTranslation } from "react-i18next";
import { Field } from "@/components/ui/field";
import { COST_TYPES, type CostType } from "@/domain/costs";
import { cn } from "@/lib/utils";
import { COST_TYPE_ICONS } from "./cost-types";

/** The kinds of cost as a grid of chips with icons, exactly one of them on. */
export function CostTypeField(props: { value: CostType; onChange: (type: CostType) => void }) {
  const { t } = useTranslation();
  return (
    <Field label={t("costs.form.type")}>
      <div role="radiogroup" aria-label={t("costs.form.type")} className="grid grid-cols-3 gap-1.5">
        {COST_TYPES.map((type) => {
          const Icon = COST_TYPE_ICONS[type];
          const on = type === props.value;
          return (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => props.onChange(type)}
              className={cn(
                "flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-md border px-1 py-2 text-center text-xs font-medium leading-tight transition-colors touch-manipulation",
                on ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent",
              )}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="line-clamp-2">{t(`costType.${type}`)}</span>
            </button>
          );
        })}
      </div>
    </Field>
  );
}
