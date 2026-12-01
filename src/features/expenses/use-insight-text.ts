import {
  CalendarX,
  Car,
  ChartLineUp,
  ChartPieSlice,
  CheckCircle,
  Hourglass,
  Scales,
  TrendUp,
  Warning,
  type Icon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { Insight } from "@/domain/expenses";
import { useFormat } from "@/i18n/use-format";
import { usePeriodName } from "./use-period-name";
import { useSpentOnName } from "./use-spent-on-name";

/** What an insight says, in the app's language, and the icon that goes with it. */
export function useInsightText(): (insight: Insight) => { text: string; icon: Icon } {
  const { t } = useTranslation();
  const format = useFormat();
  const periodName = usePeriodName();
  const nameOf = useSpentOnName();
  return (insight) => {
    switch (insight.kind) {
      case "aboveUsual":
        return {
          icon: TrendUp,
          text: t("expenses.insight.aboveUsual", {
            period: periodName(insight.period),
            times: format.decimal(insight.times),
          }),
        };
      case "yearEnd": {
        const values = { year: insight.year, amount: format.roughMoney(insight.projected) };
        if (insight.yearBudget === undefined) return { icon: ChartLineUp, text: t("expenses.insight.yearEnd", values) };
        return insight.projected > insight.yearBudget
          ? {
              icon: Warning,
              text: t("expenses.insight.yearEndOver", { ...values, over: format.roughMoney(insight.projected - insight.yearBudget) }),
            }
          : { icon: CheckCircle, text: t("expenses.insight.yearEndWithin", { ...values, budget: format.roughMoney(insight.yearBudget) }) };
      }
      case "running":
        return {
          icon: insight.overBudget ? Warning : Car,
          text: t(insight.overBudget ? "expenses.insight.runningOverBudget" : "expenses.insight.running", {
            amount: format.roughMoney(insight.perMonth),
          }),
        };
      case "topCategory": {
        const values = {
          category: nameOf(insight.on),
          share: format.percent(insight.share),
          period: periodName(insight.period),
        };
        return {
          icon: ChartPieSlice,
          text: insight.period.kind === "all" ? t("expenses.insight.topCategoryAll", values) : t("expenses.insight.topCategory", values),
        };
      }
      case "estimates": {
        const values = { percent: format.percent(Math.abs(insight.ratio - 1)), compared: insight.count };
        if (insight.verdict === "over") return { icon: TrendUp, text: t("expenses.insight.estimatesOver", values) };
        if (insight.verdict === "under") return { icon: Scales, text: t("expenses.insight.estimatesUnder", values) };
        return { icon: Scales, text: t("expenses.insight.estimatesOnPlan", values) };
      }
      case "categoryOverrun":
        return {
          icon: TrendUp,
          text: t("expenses.insight.categoryOverrun", { category: insight.category, percent: format.percent(insight.ratio - 1) }),
        };
      case "backlog": {
        const values = {
          amount: format.roughMoney(insight.likely),
          until: format.month(insight.until, { month: "long", year: "numeric" }),
          perMonth: format.roughMoney(insight.perMonth),
        };
        return {
          icon: Hourglass,
          text: insight.byBudget ? t("expenses.insight.backlogBudget", values) : t("expenses.insight.backlogPace", values),
        };
      }
      case "undated":
        return { icon: CalendarX, text: t("expenses.insight.undated", { count: insight.count, amount: format.money(insight.amount) }) };
    }
  };
}
