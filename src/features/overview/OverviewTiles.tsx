import { useTranslation } from "react-i18next";
import { Stat } from "@/components/Stat";
import type { ModsTotals } from "@/domain/overview";
import { useFormat } from "@/i18n/use-format";
import { useSpentHint } from "./use-spent-hint";

/** How many modifications the totals are about. */
export function countOf(totals: ModsTotals): number {
  return totals.counts.planned + totals.counts.bought + totals.counts.installed;
}

/** The four tiles: spent, planned, installed, on the shelf. */
export function OverviewTiles(props: { totals: ModsTotals }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { totals } = props;
  const spentHint = useSpentHint(totals);
  return (
    <dl className="grid grid-cols-2 gap-3">
      <Stat label={t("overview.spent")} value={format.money(totals.spent)} hint={spentHint} />
      <Stat
        label={t("overview.planned")}
        value={format.money(totals.planned)}
        hint={t("overview.plannedCount", { count: totals.counts.planned })}
      />
      <Stat
        label={t("overview.installed")}
        value={t("overview.installedOf", { installed: totals.counts.installed, total: countOf(totals) })}
      />
      <Stat
        label={t("overview.onShelf")}
        value={String(totals.onShelf.length)}
        hint={totals.onShelf.length > 0 ? format.money(totals.onShelfCost) : t("overview.onShelfHint")}
      />
    </dl>
  );
}
