import { useTranslation } from "react-i18next";
import { EXPENSES_TABS, paths, type ExpensesTab } from "@/app/router";
import { TabLinks } from "@/components/TabLinks";

const TAB_LABELS = {
  overview: "expenses.tabs.overview",
  records: "expenses.tabs.records",
  recurring: "expenses.tabs.recurring",
  estimates: "expenses.tabs.estimates",
} as const satisfies Record<ExpensesTab, string>;

/** The sub-tabs of the expenses, of every car or of one. */
export function ExpensesTabs(props: { carId?: number; tab: ExpensesTab }) {
  const { t } = useTranslation();
  return (
    <TabLinks
      label={t("expenses.tabs.label")}
      tabs={EXPENSES_TABS.map((tab) => ({ tab, label: t(TAB_LABELS[tab]), href: paths.expenses(props.carId, tab) }))}
      current={props.tab}
    />
  );
}
