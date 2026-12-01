import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ModsTotals } from "@/domain/overview";
import { countOf } from "@/features/overview/OverviewTiles";
import { useSpentHint } from "@/features/overview/use-spent-hint";
import { useFormat } from "@/i18n/use-format";

/**
 * The modifications of every car in one block: the money spent and still
 * planned and how many are installed, then a line each on the last twelve
 * months, what waits to be bought and what waits on the shelf.
 */
export function ModsSummary(props: { totals: ModsTotals }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { totals } = props;
  const spentLately = useSpentHint(totals);
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-semibold">{t("garage.mods.title")}</h2>
      <div className="space-y-3 rounded-lg border p-4">
        <dl className="grid grid-cols-3 gap-3">
          <Figure label={t("overview.spent")}>{format.roughMoney(totals.spent)}</Figure>
          <Figure label={t("overview.planned")}>{format.roughMoney(totals.planned)}</Figure>
          <Figure label={t("overview.installed")}>
            {t("overview.installedOf", { installed: totals.counts.installed, total: countOf(totals) })}
          </Figure>
        </dl>
        <ul className="space-y-1 border-t pt-3 text-sm text-muted-foreground">
          {spentLately && <li>{spentLately}</li>}
          <li>{t("overview.plannedCount", { count: totals.counts.planned })}</li>
          {totals.onShelf.length > 0 && (
            <li>{t("garage.mods.onShelf", { count: totals.onShelf.length, cost: format.money(totals.onShelfCost) })}</li>
          )}
        </ul>
      </div>
    </section>
  );
}

function Figure(props: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{props.label}</dt>
      <dd className="font-display text-base font-semibold tabular-nums [overflow-wrap:anywhere] min-[375px]:text-lg">{props.children}</dd>
    </div>
  );
}
