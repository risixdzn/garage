import { useTranslation } from "react-i18next";
import { PillSelect } from "@/components/ui/pill-select";
import { MOD_PRIORITIES, isModPriority, type ModPriority, type ModStatus } from "@/domain/mod";
import type { ModListView } from "@/domain/mod-list";
import { StatusFilter } from "./StatusFilter";

/** The highest first: that is the order people look for them in. */
const PRIORITY_OPTIONS: ModPriority[] = [...MOD_PRIORITIES].reverse();

/**
 * What narrows down the list: the step chips, then pills for the category
 * (when the car has any) and the priority. `total` and `counts` are of the
 * modifications the category and priority let through.
 */
export function ModFilters(props: {
  view: ModListView;
  onChange: (view: ModListView) => void;
  categories: string[];
  total: number;
  counts: Record<ModStatus, number>;
}) {
  const { t } = useTranslation();
  const { view, onChange } = props;
  return (
    <div className="mb-4 space-y-2">
      <StatusFilter value={view.status} onChange={(status) => onChange({ ...view, status })} total={props.total} counts={props.counts} />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 text-muted-foreground [scrollbar-width:none]">
        {props.categories.length > 0 && (
          <PillSelect
            label={t("car.filterCategory")}
            value={view.category ?? ""}
            options={[
              { value: "", label: t("car.filterAllCategories") },
              ...props.categories.map((name) => ({ value: name, label: name })),
            ]}
            onChange={(category) => onChange({ ...view, category: category || undefined })}
            active={view.category !== undefined}
            className="max-w-[60%] shrink-0"
          >
            {view.category ?? t("car.filterCategory")}
          </PillSelect>
        )}
        <PillSelect
          label={t("car.filterPriority")}
          value={view.priority ?? ""}
          options={[
            { value: "", label: t("car.filterAnyPriority") },
            ...PRIORITY_OPTIONS.map((priority) => ({ value: priority, label: t(`priority.${priority}.label`) })),
          ]}
          onChange={(priority) => onChange({ ...view, priority: isModPriority(priority) ? priority : undefined })}
          active={view.priority !== undefined}
          className="shrink-0"
        >
          {view.priority ? t(`priority.${view.priority}.full`) : t("car.filterPriority")}
        </PillSelect>
      </div>
    </div>
  );
}
