import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ShowAllToggle } from "@/components/ShowAllToggle";
import type { Reading } from "@/domain/mileage";
import type { Mod } from "@/domain/mod";
import { useFormat } from "@/i18n/use-format";

/** How many readings show before "show all". */
const LATEST_READINGS = 5;

/**
 * The car's readings (`readings` oldest first, as the summary has them), shown
 * newest first with the distance since the one before and where each came
 * from; past the latest few only when asked for. The ones logged by hand or
 * with a service open on a tap.
 */
export function ReadingList(props: { readings: readonly Reading[]; mods: readonly Mod[]; onEdit: (reading: Reading) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [showAll, setShowAll] = useState(false);
  const { readings } = props;
  const source = (reading: Reading) => {
    if (reading.serviceId !== undefined) return t("mileage.fromService");
    if (reading.costId !== undefined) return t("mileage.fromFuel");
    const mod = props.mods.find((m) => m.id === reading.modId);
    return mod ? t("mileage.fromMod", { name: mod.name }) : "";
  };
  const rows = readings.map((reading, i) => ({ reading, delta: i > 0 ? reading.km - readings[i - 1].km : undefined })).reverse();
  const shown = showAll ? rows : rows.slice(0, LATEST_READINGS);
  // the hints say why a row in view doesn't open
  const showsInstallReading = shown.some(({ reading }) => reading.modId !== undefined);
  const showsFuelReading = shown.some(({ reading }) => reading.costId !== undefined);
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-semibold">{t("mileage.historyTitle")}</h2>
      {rows.length === 0 && (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t("mileage.historyEmpty")}</p>
      )}
      {rows.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {shown.map(({ reading, delta }) => {
            const editable = reading.modId === undefined && reading.costId === undefined;
            const content = (
              <>
                <span className="min-w-0">
                  <span className="block text-sm font-medium tabular-nums">{format.distance(reading.km)}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[format.day(reading.date), source(reading)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {delta !== undefined && (
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {t("mileage.sincePrevious", { distance: format.distance(delta) })}
                  </span>
                )}
              </>
            );
            return (
              <li key={reading.id}>
                {editable ? (
                  <button
                    onClick={() => props.onEdit(reading)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left touch-manipulation"
                  >
                    {content}
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-3 px-4 py-3">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > LATEST_READINGS && <ShowAllToggle all={showAll} count={rows.length} onToggle={setShowAll} />}
      {showsInstallReading && <p className="text-xs text-muted-foreground">{t("mileage.readingForm.linkedHint")}</p>}
      {showsFuelReading && <p className="text-xs text-muted-foreground">{t("mileage.readingForm.fuelHint")}</p>}
    </section>
  );
}
