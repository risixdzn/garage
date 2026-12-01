import { useMemo } from "react";
import { Plus, UploadSimple, Wrench } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { readingFor, type Reading } from "@/domain/mileage";
import { countByStatus, spending, type Mod } from "@/domain/mod";
import { applyView, hasExtraFilters, withoutFilters, type ModListView } from "@/domain/mod-list";
import type { Photo } from "@/domain/photo";
import { distanceSince, type MileageSummary } from "@/features/mileage/mileage-summary";
import { ModCard } from "@/features/mods/ModCard";
import { ModFilters } from "@/features/mods/ModFilters";
import { SortPill } from "@/features/mods/SortPill";
import { SheetActions } from "@/features/sheet/SheetActions";
import { useFormat } from "@/i18n/use-format";
import { useGrowingList } from "@/lib/use-growing-list";

/**
 * A car's modifications: the count and the money of what the filters let
 * through, the filters and the order, the spreadsheet import and export, and
 * the cards, drawn a page at a time.
 */
export function ModsTab(props: {
  mods: Mod[];
  photos: Photo[];
  coverId?: number;
  mileage?: MileageSummary;
  view: ModListView;
  categories: string[];
  onView: (view: ModListView) => void;
  onAdd: () => void;
  onEdit: (mod: Mod) => void;
  onImport: () => void;
  carName: string;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const { mods, view } = props;
  // the numbers under the heading and on the step chips are of what the category and priority let through
  const inScope = applyView(mods, { ...view, status: undefined }, format.language);
  const shown = applyView(inScope, view, format.language);
  const counts = countByStatus(inScope);
  const { spent, planned } = spending(inScope);
  const { count, more, marker } = useGrowingList(shown.length, view);
  // each card's photos, the same list from one drawing to the next, so a card is only drawn again when it changed
  const photosByMod = useMemo(() => groupByMod(props.photos), [props.photos]);
  return (
    <section>
      <div className="mb-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">{t("car.modsHeading")}</h2>
          {mods.length > 1 && <SortPill sort={view.sort} onChange={(sort) => props.onView({ ...view, sort })} />}
        </div>
        {mods.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {t("car.modsCount", { installed: counts.installed, total: inScope.length })}
            {(spent > 0 || planned > 0) && <> · {t("car.spentLine", { spent: format.money(spent), planned: format.money(planned) })}</>}
          </p>
        )}
      </div>
      {mods.length > 0 && (
        <>
          <Button className="mb-3 w-full" onClick={props.onAdd}>
            <Plus className="h-4 w-4" /> {t("car.addMod")}
          </Button>
          <ModFilters view={view} onChange={props.onView} categories={props.categories} total={inScope.length} counts={counts} />
          <SheetActions carName={props.carName} mods={mods} onImport={props.onImport} />
        </>
      )}

      {mods.length === 0 && (
        <Empty icon={<Wrench className="h-6 w-6" />} title={t("car.emptyTitle")} description={t("car.emptyDescription")}>
          <Button onClick={props.onAdd}>
            <Plus className="h-4 w-4" /> {t("car.addFirstMod")}
          </Button>
          <Button variant="outline" size="sm" onClick={props.onImport}>
            <UploadSimple className="h-4 w-4" /> {t("sheet.importFromSheet")}
          </Button>
        </Empty>
      )}
      {mods.length > 0 && shown.length === 0 && <NothingShown view={view} onClear={() => props.onView(withoutFilters(view))} />}

      <ul className="grid gap-3">
        {shown.slice(0, count).map((mod) => (
          <li key={mod.id} className="min-w-0">
            <ModCard
              mod={mod}
              mods={mods}
              photos={photosByMod.get(mod.id) || NO_PHOTOS}
              coverId={props.coverId}
              sinceInstall={props.mileage ? distanceSince(props.mileage, readingFor(props.mileage.readings, { modId: mod.id })) : undefined}
              readings={props.mileage ? props.mileage.readings : NO_READINGS}
              onEdit={props.onEdit}
            />
          </li>
        ))}
      </ul>
      {/* the rest of a long list is drawn as this comes near the screen */}
      {more && <div ref={marker} className="h-24" aria-hidden />}
    </section>
  );
}

const NO_PHOTOS: Photo[] = [];
const NO_READINGS: Reading[] = [];

/** The photos of each modification, by its id. */
function groupByMod(photos: readonly Photo[]): Map<number, Photo[]> {
  const byMod = new Map<number, Photo[]>();
  for (const photo of photos) {
    if (photo.modId === undefined) continue;
    const ofMod = byMod.get(photo.modId);
    if (ofMod) ofMod.push(photo);
    else byMod.set(photo.modId, [photo]);
  }
  return byMod;
}

/** Why the list is empty although the car has modifications, and the way out when it is the category or priority. */
function NothingShown(props: { view: ModListView; onClear: () => void }) {
  const { t } = useTranslation();
  const { view } = props;
  if (hasExtraFilters(view)) {
    return (
      <div className="grid justify-items-center gap-3 py-10 text-center text-sm">
        <p className="text-muted-foreground">{t("car.noMatches")}</p>
        <Button variant="outline" size="sm" onClick={props.onClear}>
          {t("car.clearFilters")}
        </Button>
      </div>
    );
  }
  return view.status ? <p className="py-10 text-center text-sm text-muted-foreground">{t(`status.${view.status}.nothing`)}</p> : null;
}
