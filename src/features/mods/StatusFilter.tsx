import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { MOD_STATUSES, type ModStatus } from "@/domain/mod";
import { cn } from "@/lib/utils";
import { STATUS_ICONS } from "./status-info";

/** "All · Planned · Bought · Installed" chips with a count on each. No `value` means all. */
export function StatusFilter(props: {
  value: ModStatus | undefined;
  onChange: (value: ModStatus | undefined) => void;
  total: number;
  counts: Record<ModStatus, number>;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]" role="tablist" aria-label={t("car.filterLabel")}>
      <FilterChip on={props.value === undefined} onClick={() => props.onChange(undefined)}>
        {t("car.filterAll", { total: props.total })}
      </FilterChip>
      {MOD_STATUSES.map((status) => {
        const Icon = STATUS_ICONS[status];
        return (
          <FilterChip key={status} on={props.value === status} onClick={() => props.onChange(status)}>
            <Icon className="h-4 w-4" /> {t(`status.${status}.label`)} {props.counts[status].toLocaleString(i18n.language)}
          </FilterChip>
        );
      })}
    </div>
  );
}

function FilterChip(props: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      role="tab"
      aria-selected={props.on}
      onClick={props.onClick}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors touch-manipulation",
        props.on ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-accent",
      )}
    >
      {props.children}
    </button>
  );
}
