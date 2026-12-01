import { Bell, Car as CarIcon, CaretRight, Gauge, Wrench } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { paths } from "@/app/router";
import { Card } from "@/components/ui/card";
import { carSubtitle, carTitle } from "@/domain/car";
import type { MileageSignals } from "@/domain/mileage";
import { needsAttention } from "@/features/mileage/mileage-summary";
import { STATUS_ICONS } from "@/features/mods/status-info";
import { CoverBanner } from "@/features/photos/CoverBanner";
import { PhotoThumb } from "@/features/photos/PhotoThumb";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import type { CarAtAGlance } from "./cars-at-a-glance";

/**
 * A car on the home, leading to its screen: its picture small beside the name,
 * then a line of where it stands (odometer, modifications installed and to do)
 * and what it needs, as far as there is something to say. The only car of a
 * garage (`alone`) gets its picture wide.
 */
export function CarCard(props: { entry: CarAtAGlance; alone: boolean }) {
  const { car, cover, odometer, signals } = props.entry;
  const { t } = useTranslation();
  const format = useFormat();
  const title = carTitle(car);
  const subtitle = carSubtitle(car);
  const { counts } = signals.overview;
  const toDo = counts.planned + counts.bought;
  const hasMods = counts.installed + toDo > 0;
  const InstalledIcon = STATUS_ICONS.installed;
  const PlannedIcon = STATUS_ICONS.planned;
  const fact = "inline-flex items-center gap-1";
  return (
    <a href={paths.car(car.id)} className="block rounded-lg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
      <Card className="overflow-hidden transition-colors active:bg-accent">
        {props.alone && cover && <CoverBanner photo={cover} alt={t("photos.coverAlt", { name: title })} className="aspect-[5/2]" />}
        <div className="space-y-3 p-3">
          <div className="flex items-center gap-3">
            {!props.alone && (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground">
                {cover ? (
                  <PhotoThumb
                    id={`photo-${cover.id}-thumb`}
                    blob={cover.thumb}
                    alt={t("photos.coverAlt", { name: title })}
                    className="h-full w-full"
                  />
                ) : (
                  <CarIcon className="h-6 w-6" />
                )}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-lg font-semibold leading-tight">{title}</h2>
              {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
            </div>
            <CaretRight className="h-5 w-5 shrink-0 text-muted-foreground" />
          </div>
          {(odometer !== undefined || hasMods || needsAttention(signals.mileage)) && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
              {odometer !== undefined && (
                <span className={cn(fact, "font-medium tabular-nums text-foreground")}>
                  <Gauge className="h-4 w-4" /> {format.distance(odometer)}
                </span>
              )}
              {hasMods && (
                <>
                  <span className={fact}>
                    <InstalledIcon className="h-4 w-4" /> {t("garage.installedCount", { count: counts.installed })}
                  </span>
                  <span className={fact}>
                    <PlannedIcon className="h-4 w-4" /> {t("garage.toDoCount", { count: toDo })}
                  </span>
                </>
              )}
              <AttentionChips attention={signals.mileage} />
            </p>
          )}
        </div>
      </Card>
    </a>
  );
}

/** Small labels when the car needs something: a mileage reading, or a service soon or overdue. Outlined, so they don't pass for buttons inside the card's link. */
function AttentionChips({ attention }: { attention: MileageSignals }) {
  const { t } = useTranslation();
  const chip = "inline-flex h-6 items-center gap-1 rounded-md border border-foreground/40 px-2 text-xs font-medium text-foreground";
  const service = attention.outlook?.state;
  return (
    <>
      {attention.reminder.due && (
        <span className={chip}>
          <Bell className="h-3.5 w-3.5" weight="fill" /> {t("mileage.badge")}
        </span>
      )}
      {(service === "soon" || service === "overdue") && (
        <span className={chip}>
          <Wrench className="h-3.5 w-3.5" weight="fill" /> {service === "soon" ? t("service.badgeSoon") : t("service.badgeOverdue")}
        </span>
      )}
    </>
  );
}
