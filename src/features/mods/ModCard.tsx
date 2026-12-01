import { memo, useState } from "react";
import { ArrowSquareOut, PencilSimple, Warning } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { advanceMod } from "@/data/mods";
import { today } from "@/domain/dates";
import { neededBy, needsOf, stillToDo, totalWithNeeds } from "@/domain/dependencies";
import { hostOf } from "@/domain/links";
import { modTotal, type Expense, type Mod, type ModLink, type ModPriority } from "@/domain/mod";
import type { Reading } from "@/domain/mileage";
import type { Photo } from "@/domain/photo";
import { InstallSheet } from "./InstallSheet";
import { PhotoThumb } from "@/features/photos/PhotoThumb";
import { PhotoViewer } from "@/features/photos/PhotoViewer";
import { usePhotoActions } from "@/features/photos/use-photo-actions";
import { nextStatus } from "@/domain/timeline";
import { useFormat } from "@/i18n/use-format";
import { alertFailure } from "@/lib/alert-failure";
import { cn } from "@/lib/utils";
import { ModTimeline } from "./ModTimeline";
import { PRIORITY_ICONS } from "./priority-info";
import { STATUS_ICONS } from "./status-info";

/**
 * `mods` are the car's, to show what this one needs and what needs it;
 * `onEdit` opens a modification, this one from its pencil or one of those
 * from its name; `sinceInstall` is the distance driven since it was
 * installed, when the odometer was logged then; `readings` are the car's.
 *
 * Drawn again only when something it is given changes: a long list adds
 * cards as it is scrolled, and the ones already there should not pay for it.
 */
export const ModCard = memo(function ModCard(props: {
  mod: Mod;
  mods: Mod[];
  photos: Photo[];
  coverId?: number;
  sinceInstall?: number;
  readings: Reading[];
  onEdit: (mod: Mod) => void;
}) {
  const { mod, photos } = props;
  const { t } = useTranslation();
  const format = useFormat();
  const brandAndCategory = [mod.brand, mod.category].filter(Boolean).join(" · ");
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 pb-3">
        <div className="min-w-0 flex-1">
          <CardTitle className="break-words leading-snug">{mod.name}</CardTitle>
          {brandAndCategory && <p className="mt-0.5 break-words text-sm text-muted-foreground">{brandAndCategory}</p>}
          {mod.expenses.length > 0 && (
            <p className="mt-1 text-sm">
              <span className="font-medium">{format.money(modTotal(mod))}</span>
              {mod.expenses.length > 1 && (
                <span className="text-muted-foreground"> · {t("modCard.expenseCount", { count: mod.expenses.length })}</span>
              )}
            </p>
          )}
          {mod.priority !== "medium" && <PriorityBadge priority={mod.priority} />}
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 -mt-1.5 h-9 w-9 shrink-0"
          onClick={() => props.onEdit(mod)}
          aria-label={t("modCard.edit", { name: mod.name })}
        >
          <PencilSimple className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        <ModTimeline status={mod.status} dates={mod.dates} />
        {props.sinceInstall !== undefined && props.sinceInstall > 0 && (
          <p className="text-xs text-muted-foreground">{t("mileage.sinceInstall", { distance: format.distance(props.sinceInstall) })}</p>
        )}
        <Relations mod={mod} mods={props.mods} onOpen={props.onEdit} />
        {photos.length > 0 && <ModPhotos mod={mod} photos={photos} coverId={props.coverId} />}
        {mod.expenses.length > 1 && <ExpenseBreakdown expenses={mod.expenses} />}
        {mod.notes && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{mod.notes}</p>}
        {mod.links.length > 0 && <LinkButtons links={mod.links} />}
        <AdvanceButton mod={mod} readings={props.readings} />
      </CardContent>
    </Card>
  );
});

/** High stands out, low stays quiet; medium, the usual, shows nothing at all. */
function PriorityBadge(props: { priority: ModPriority }) {
  const { t } = useTranslation();
  const Icon = PRIORITY_ICONS[props.priority];
  return (
    <p
      className={cn(
        "mt-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
        props.priority === "high" ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground",
      )}
    >
      <Icon className="h-3 w-3" weight="bold" /> {t(`priority.${props.priority}.full`)}
    </p>
  );
}

/** What can be left to do on a needed modification, in the order it is called out. */
const STEPS_TO_DO = ["buy", "install"] as const;

/**
 * What this modification needs and what needs it, each a button that opens the
 * other one. A needed one that has fallen a step behind is called out, and
 * the cost of it all together is added up.
 */
function Relations(props: { mod: Mod; mods: Mod[]; onOpen: (mod: Mod) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { mod, mods } = props;
  const needs = needsOf(mod, mods);
  const dependents = neededBy(mod, mods);
  if (needs.length === 0 && dependents.length === 0) return null;
  const withNeeds = totalWithNeeds(mod, mods);
  return (
    <div className="space-y-2 border-t pt-3 text-sm">
      {needs.length > 0 && <RelatedMods label={t("modCard.needs")} mods={needs} onOpen={props.onOpen} />}
      {STEPS_TO_DO.map((step) => {
        const behind = needs.filter((need) => stillToDo(need, mod) === step);
        return (
          behind.length > 0 && (
            <p key={step} className="flex items-start gap-1.5 font-medium">
              <Warning className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">
                {t(`modCard.stillTo.${step}`, { names: behind.map((need) => need.name).join(", ") })}
              </span>
            </p>
          )
        );
      })}
      {withNeeds > modTotal(mod) && <p className="text-muted-foreground">{t("modCard.withNeeds", { total: format.money(withNeeds) })}</p>}
      {dependents.length > 0 && <RelatedMods label={t("modCard.neededFor")} mods={dependents} onOpen={props.onOpen} />}
    </div>
  );
}

function RelatedMods(props: { label: string; mods: Mod[]; onOpen: (mod: Mod) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted-foreground">{props.label}</span>
      {props.mods.map((other) => {
        const Icon = STATUS_ICONS[other.status];
        return (
          <Button key={other.id} variant="outline" size="sm" className="h-8 max-w-full rounded-full" onClick={() => props.onOpen(other)}>
            <Icon className="h-3.5 w-3.5" />
            <span className="truncate">{other.name}</span>
          </Button>
        );
      })}
    </div>
  );
}

/** The modification's photos as a row of small squares; a tap opens the viewer. */
function ModPhotos(props: { mod: Mod; photos: Photo[]; coverId?: number }) {
  const { t } = useTranslation();
  const [viewing, setViewing] = useState<number | null>(null);
  const actions = usePhotoActions(props.mod.carId);
  const caption = t("photos.photoOf", { name: props.mod.name });
  return (
    <>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
        {props.photos.map((photo, i) => (
          <li key={photo.id} className="h-16 w-16 shrink-0">
            <PhotoThumb
              id={`photo-${photo.id}-thumb`}
              blob={photo.thumb}
              alt={caption}
              className="h-full w-full"
              onClick={() => setViewing(i)}
            />
          </li>
        ))}
      </ul>
      {viewing !== null && (
        <PhotoViewer
          photos={props.photos}
          start={viewing}
          captionOf={() => caption}
          coverId={props.coverId}
          onSetCover={actions.makeCover}
          onDelete={actions.remove}
          onClose={() => setViewing(null)}
        />
      )}
    </>
  );
}

function ExpenseBreakdown(props: { expenses: Expense[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <ul className="space-y-0.5 border-t pt-3 text-sm">
      {props.expenses.map((expense, i) => (
        // a read-only list of items without ids, never reordered here, so the position is a stable key
        <li key={i} className="flex justify-between gap-3">
          <span className="truncate text-muted-foreground">{expense.label || t("modCard.expenseFallback")}</span>
          <span className="tabular-nums">{format.money(expense.amount)}</span>
        </li>
      ))}
    </ul>
  );
}

function LinkButtons(props: { links: ModLink[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {props.links.map((link, i) => (
        // same as the expenses above
        <Button key={i} variant="secondary" size="sm" asChild>
          <a href={link.url} target="_blank" rel="noopener noreferrer" className="max-w-full">
            <ArrowSquareOut className="h-3.5 w-3.5" />
            <span className="truncate">{link.label || hostOf(link.url)}</span>
          </a>
        </Button>
      ))}
    </div>
  );
}

/**
 * "Mark as bought today": moves the mod on one step and stamps today. Becoming
 * installed first asks, optionally, for the odometer. Hidden once installed.
 */
function AdvanceButton(props: { mod: Mod; readings: Reading[] }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const next = nextStatus(props.mod.status);
  if (!next) return null;
  const Icon = STATUS_ICONS[next];
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="w-full"
        title={t("modCard.markAsHint")}
        onClick={() => {
          if (next === "installed") setAsking(true);
          else advanceMod(props.mod, today()).catch(alertFailure(t("modCard.advanceFailed")));
        }}
      >
        <Icon className="h-4 w-4" /> {t(`modCard.markAs.${next}`)}
      </Button>
      {asking && <InstallSheet mod={props.mod} readings={props.readings} onClose={() => setAsking(false)} />}
    </>
  );
}
