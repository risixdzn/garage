import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ShowAllToggle } from "@/components/ShowAllToggle";
import { Stat } from "@/components/Stat";
import { TipList } from "@/components/TipList";
import { MIN_HISTORY, isUnderWay, type ExpenseSummary, type Period } from "@/domain/expenses";
import { useFormat } from "@/i18n/use-format";
import { BudgetCard } from "./BudgetCard";
import { CategoryList } from "./CategoryList";
import { PeriodControls } from "./PeriodControls";
import { Section } from "./Section";
import { SpendingChart } from "./SpendingChart";
import { useInsightText } from "./use-insight-text";

/** How many insights show before "See all". */
const FIRST_INSIGHTS = 3;

/**
 * The period at a glance: what was spent and the usual month, the budget, what
 * the numbers say, the months side by side and where the money went.
 */
export function OverviewTab(props: {
  summary: ExpenseSummary;
  period: Period;
  today: string;
  /** The garage's budget and the way to change it; left out when it says nothing here (one car of several). */
  budget?: { monthly?: number; onEdit: () => void };
  onPeriod: (period: Period) => void;
}) {
  const { t } = useTranslation();
  const { summary, period } = props;
  return (
    <div className="space-y-6">
      <PeriodControls period={period} today={props.today} firstDay={summary.firstDay} onChange={props.onPeriod} />
      <div className="space-y-3">
        <Tiles summary={summary} />
        {props.budget && (
          <BudgetCard
            monthly={props.budget.monthly}
            summary={summary}
            period={period}
            underWay={isUnderWay(period, props.today)}
            onEdit={props.budget.onEdit}
          />
        )}
      </div>
      <Insights summary={summary} />
      <Section title={period.kind === "all" ? t("expenses.chart.byYear") : t("expenses.chart.byMonth")}>
        <SpendingChart bars={summary.bars} selected={period} budget={summary.barBudget} onPick={props.onPeriod} />
      </Section>
      {summary.categories.length > 0 && (
        <Section title={t("expenses.categoriesTitle")}>
          <CategoryList categories={summary.categories} total={summary.total} />
        </Section>
      )}
    </div>
  );
}

/** The period's money and the usual month; in whole units, as these totals grow big. */
function Tiles({ summary }: { summary: ExpenseSummary }) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <dl className="grid grid-cols-2 gap-3">
      <Stat
        label={t("expenses.tiles.spent")}
        value={format.roughMoney(summary.total)}
        hint={t("expenses.tiles.records", { count: summary.count })}
      />
      <Stat
        label={t("expenses.tiles.pace")}
        value={summary.pace === undefined ? "—" : format.roughMoney(summary.pace.amount)}
        hint={
          summary.pace === undefined
            ? t("expenses.tiles.paceNone", { months: MIN_HISTORY })
            : t("expenses.tiles.paceHint", { months: summary.pace.months })
        }
      />
    </dl>
  );
}

/** What the numbers say: the first few, the rest behind "See all". */
function Insights({ summary }: { summary: ExpenseSummary }) {
  const { t } = useTranslation();
  const text = useInsightText();
  const [all, setAll] = useState(false);
  const { insights } = summary;
  if (insights.length === 0) return null;
  const shown = all ? insights : insights.slice(0, FIRST_INSIGHTS);
  return (
    <Section title={t("expenses.insightsTitle")}>
      <TipList items={shown.map((insight) => ({ key: insight.kind, ...text(insight) }))} />
      {insights.length > FIRST_INSIGHTS && <ShowAllToggle all={all} count={insights.length} onToggle={setAll} />}
    </Section>
  );
}
