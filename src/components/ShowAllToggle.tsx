import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

/** Under a list that shows only its first few: opens it to all `count` of them, and back. */
export function ShowAllToggle(props: { all: boolean; count: number; onToggle: (all: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Button variant="ghost" size="sm" className="w-full" aria-expanded={props.all} onClick={() => props.onToggle(!props.all)}>
      {props.all ? t("common.showFewer") : t("common.showAll", { count: props.count })}
    </Button>
  );
}
