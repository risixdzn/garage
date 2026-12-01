import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { PERIOD_KINDS, isUnderWay, shiftPeriod, startsAfter, withKind, type Period, type PeriodKind } from "@/domain/expenses";
import { usePeriodName } from "./use-period-name";

const KIND_LABELS = {
  month: "expenses.period.month",
  year: "expenses.period.year",
  all: "expenses.period.all",
} as const satisfies Record<PeriodKind, string>;

/**
 * Month, year or all of it, and the arrows to the one before and after: never
 * before the first expense (`firstDay`), never past the one under way.
 */
export function PeriodControls(props: { period: Period; today: string; firstDay?: string; onChange: (period: Period) => void }) {
  const { t } = useTranslation();
  const periodName = usePeriodName();
  const { period, today, onChange } = props;
  return (
    <div className="space-y-2">
      <Segmented
        label={t("expenses.period.label")}
        value={period.kind}
        options={PERIOD_KINDS.map((kind) => ({ value: kind, label: t(KIND_LABELS[kind]) }))}
        onChange={(kind) => onChange(withKind(period, kind, today))}
      />
      {period.kind !== "all" && (
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("expenses.period.previous")}
            disabled={!startsAfter(period, props.firstDay)}
            onClick={() => onChange(shiftPeriod(period, -1))}
          >
            <CaretLeft className="h-5 w-5" />
          </Button>
          <p className="min-w-0 truncate font-display text-lg font-semibold first-letter:uppercase" aria-live="polite">
            {periodName(period)}
          </p>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("expenses.period.next")}
            disabled={isUnderWay(period, today)}
            onClick={() => onChange(shiftPeriod(period, 1))}
          >
            <CaretRight className="h-5 w-5" />
          </Button>
        </div>
      )}
    </div>
  );
}
