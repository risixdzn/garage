import { Plus } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { Cost, DuePayment, Recurring } from "@/domain/costs";
import { RecurringList } from "@/features/costs/RecurringList";
import { Section } from "./Section";
import { UpcomingList } from "./UpcomingList";

/** The costs that come back: the payments due soon, then every recurring cost and the way to add one. */
export function RecurringTab(props: {
  upcoming: DuePayment[];
  recurring: Recurring[];
  costs: Cost[];
  today: string;
  carNames?: Map<number, string>;
  onOpenPayment: (payment: DuePayment) => void;
  onOpenRecurring: (recurring: Recurring) => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      {props.upcoming.length > 0 && (
        <Section title={t("expenses.upcomingTitle")}>
          <UpcomingList payments={props.upcoming} carNames={props.carNames} onOpen={props.onOpenPayment} />
        </Section>
      )}
      <Section title={t("expenses.recurringTitle")}>
        {props.recurring.length > 0 ? (
          <RecurringList
            recurring={props.recurring}
            costs={props.costs}
            today={props.today}
            carNames={props.carNames}
            onOpen={props.onOpenRecurring}
          />
        ) : (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t("expenses.recurringNone")}</p>
        )}
        <Button variant="outline" className="w-full" onClick={props.onAdd}>
          <Plus className="h-4 w-4" /> {t("expenses.addRecurring")}
        </Button>
      </Section>
    </div>
  );
}
