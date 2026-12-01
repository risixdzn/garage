import { Plus } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { ExpenseRecord, ExpenseSummary, Period } from "@/domain/expenses";
import { useFormat } from "@/i18n/use-format";
import { PeriodControls } from "./PeriodControls";
import { RecordList } from "./RecordList";
import { Section } from "./Section";

/** Every expense of the period, one by one, under how many they are and what they add up to; and the way to add one. */
export function RecordsTab(props: {
  summary: ExpenseSummary;
  period: Period;
  today: string;
  carNames?: Map<number, string>;
  onPeriod: (period: Period) => void;
  onOpen: (record: ExpenseRecord) => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const { summary, period } = props;
  return (
    <div className="space-y-6">
      <PeriodControls period={period} today={props.today} firstDay={summary.firstDay} onChange={props.onPeriod} />
      <Section
        title={t("expenses.records.title")}
        aside={
          <Button variant="outline" size="sm" className="shrink-0" onClick={props.onAdd}>
            <Plus className="h-4 w-4" /> {t("expenses.addCost")}
          </Button>
        }
      >
        {summary.records.length > 0 ? (
          <>
            <p className="text-sm tabular-nums text-muted-foreground">
              {t("expenses.tiles.records", { count: summary.count })} · {format.money(summary.total)}
            </p>
            <RecordList records={summary.records} period={period} carNames={props.carNames} onOpen={props.onOpen} />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{t("expenses.records.none")}</p>
        )}
      </Section>
    </div>
  );
}
