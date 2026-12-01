import { ArrowsDownUp } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { PillSelect } from "@/components/ui/pill-select";
import { MOD_SORTS, isModSort, type ModSort } from "@/domain/mod-list";

/** The order the list of modifications is in, as a pill that opens the choices. */
export function SortPill(props: { sort: ModSort; onChange: (sort: ModSort) => void }) {
  const { t } = useTranslation();
  return (
    <PillSelect
      label={t("car.sortLabel")}
      value={props.sort}
      options={MOD_SORTS.map((sort) => ({ value: sort, label: t(`car.sort.${sort}.option`) }))}
      onChange={(sort) => {
        if (isModSort(sort)) props.onChange(sort);
      }}
      icon={<ArrowsDownUp className="h-4 w-4 shrink-0" />}
      className="shrink-0 text-muted-foreground"
    >
      {t(`car.sort.${props.sort}.short`)}
    </PillSelect>
  );
}
