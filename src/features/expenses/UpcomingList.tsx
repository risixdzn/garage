import { useTranslation } from "react-i18next";
import type { DuePayment } from "@/domain/costs";
import { COST_TYPE_ICONS } from "@/features/costs/cost-types";
import { useFormat } from "@/i18n/use-format";

/** The recurring costs' payments coming up, the soonest first; tapping one opens it. */
export function UpcomingList(props: { payments: DuePayment[]; carNames?: Map<number, string>; onOpen: (payment: DuePayment) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <ul className="divide-y rounded-lg border">
      {props.payments.map((payment) => {
        const { recurring, due } = payment;
        const Icon = COST_TYPE_ICONS[recurring.type];
        return (
          <li key={recurring.id + "@" + due}>
            <button
              type="button"
              onClick={() => props.onOpen(payment)}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-accent"
            >
              <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{t(`costType.${recurring.type}`)}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[format.day(due), recurring.note, props.carNames?.get(recurring.carId)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-sm tabular-nums">{format.money(recurring.amount)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
