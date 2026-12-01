import { useTranslation } from "react-i18next";
import type { CategorySpending } from "@/domain/overview";
import { useFormat } from "@/i18n/use-format";

/** Spending by category as bars: the filled part is spent, the light part still planned. */
export function CategoryBars(props: { categories: CategorySpending[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const most = Math.max(...props.categories.map((each) => each.spent + each.planned));
  const share = (amount: number) => `${(100 * amount) / most}%`;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-semibold">{t("overview.categoriesTitle")}</h2>
        <p className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-primary" />
            {t("overview.legendSpent")}
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-primary/30" />
            {t("overview.legendPlanned")}
          </span>
        </p>
      </div>
      <ul className="space-y-2.5 rounded-lg border p-4">
        {props.categories.map((each) => (
          // "" is the uncategorised row, and no other row has it
          <li key={each.category} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">{each.category || t("overview.uncategorized")}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{format.money(each.spent + each.planned)}</span>
            </div>
            <div
              className="mt-1 flex h-2 w-full gap-px overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={t("overview.categoryLine", { spent: format.money(each.spent), planned: format.money(each.planned) })}
            >
              <span className="h-full bg-primary" style={{ width: share(each.spent) }} />
              <span className="h-full bg-primary/30" style={{ width: share(each.planned) }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
