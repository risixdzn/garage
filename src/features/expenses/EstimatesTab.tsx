import { useTranslation } from "react-i18next";
import { Stat } from "@/components/Stat";
import type { ExpenseSummary } from "@/domain/expenses";
import type { Mod } from "@/domain/mod";
import { useFormat } from "@/i18n/use-format";
import { EstimatesSection } from "./EstimatesSection";
import { Section } from "./Section";

/**
 * The plan against what happened: what is still planned and how costs have
 * compared with it, then the modifications one by one.
 */
export function EstimatesTab(props: { summary: ExpenseSummary; carNames?: Map<number, string>; onOpen: (mod: Mod) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { backlog, estimates } = props.summary;
  const compared = estimates.rows.length;
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3">
        <Stat
          label={t("expenses.tiles.planned")}
          value={format.roughMoney(backlog.planned)}
          hint={backlog.likely !== backlog.planned ? t("expenses.tiles.likely", { amount: format.roughMoney(backlog.likely) }) : undefined}
        />
        <Stat
          label={t("expenses.tiles.versusPlan")}
          value={estimates.change === undefined ? "—" : estimates.change === 0 ? "=" : format.change(estimates.change)}
          hint={compared === 0 ? t("expenses.tiles.versusPlanNone") : t("expenses.tiles.versusPlanHint", { count: compared })}
        />
      </dl>
      <Section title={t("expenses.estimates.title")}>
        <EstimatesSection estimates={estimates} carNames={props.carNames} onOpen={props.onOpen} />
      </Section>
    </div>
  );
}
