import type { ReactNode } from "react";
import { ArrowLeft, PencilSimple } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { carTabPath, paths, type CarTab } from "@/app/router";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { carSubtitle, carTitle, type Car } from "@/domain/car";
import type { Photo } from "@/domain/photo";
import { CarHero } from "./CarHero";
import { CarSwitcher } from "./CarSwitcher";
import { CarTabs } from "./CarTabs";

/**
 * What every tab of a car shares: the way around (back to the garage, another
 * car on the same tab, edit), the car's name (over its cover photo when
 * `cover` is given, as the summary does), and the tabs. The tab's own content
 * goes inside; the screen that owns the tab opens the car's form on `onEdit`.
 */
export function CarFrame(props: { car: Car; tab: CarTab; cover?: Photo; onEdit: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  const { car } = props;
  const subtitle = carSubtitle(car);
  return (
    <Screen compactTop>
      <header className="-mx-3 mb-3 flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon" asChild>
          <a href={paths.garage} aria-label={t("car.back")}>
            <ArrowLeft className="h-5 w-5" />
          </a>
        </Button>
        <CarSwitcher car={car} pathFor={(carId) => carTabPath(carId, props.tab)} />
        <Button variant="ghost" size="icon" onClick={props.onEdit} aria-label={t("car.edit")} title={t("car.edit")}>
          <PencilSimple className="h-5 w-5" />
        </Button>
      </header>
      {props.cover ? (
        <CarHero car={car} cover={props.cover} />
      ) : (
        <div className="mb-4">
          <h1 className="break-words font-display text-2xl font-bold tracking-tight">{carTitle(car)}</h1>
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        </div>
      )}
      <CarTabs carId={car.id} tab={props.tab} />
      {props.children}
    </Screen>
  );
}
