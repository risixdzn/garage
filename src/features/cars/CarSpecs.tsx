import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { Car } from "@/domain/car";
import { useFormat } from "@/i18n/use-format";
import { specRows } from "./car-specs";

/** How many facts the one-line summary shows before "All specs" is needed. */
const LINE_SPECS = 4;

/**
 * The car's facts in one quiet line under the title (engine, fuel, transmission…),
 * opening into the full table on request; a small nudge to add some when there are none.
 */
export function CarSpecs(props: { car: Car; onEdit: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [open, setOpen] = useState(false);
  const specs = specRows(props.car, format.currency, format.language);
  if (specs.length === 0) {
    return (
      <Button variant="link" size="sm" className="h-auto px-0 text-muted-foreground" onClick={props.onEdit}>
        {t("car.addSpecs")}
      </Button>
    );
  }
  const line = specs.slice(0, LINE_SPECS).map((spec) => spec.value);
  return (
    <div className="space-y-2">
      {!open && <p className="text-sm text-muted-foreground">{line.join(" · ")}</p>}
      {open && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border p-4">
          {specs.map(({ spec, value }) => (
            <div key={spec} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{t(`car.specs.${spec}`)}</dt>
              <dd className="break-words text-sm font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {(specs.length > LINE_SPECS || open) && (
        <Button variant="link" size="sm" className="h-auto px-0 text-muted-foreground" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? t("car.specsHide") : t("car.specsShow")}
        </Button>
      )}
    </div>
  );
}
