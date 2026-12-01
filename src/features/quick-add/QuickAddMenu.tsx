import type { ReactNode } from "react";
import { Camera, Car as CarIcon, GasPump, Gauge, Receipt, Wrench, type Icon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { PillSelect } from "@/components/ui/pill-select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { addPhotos } from "@/data/photos";
import { carTitle, type Car } from "@/domain/car";
import { AddPhotosButton } from "@/features/photos/AddPhotosButton";
import { alertFailure } from "@/lib/alert-failure";
import { cn } from "@/lib/utils";
import type { QuickAddKind } from "./QuickAddForm";

/** What can be logged for a car, the most frequent first. */
const FOR_A_CAR: { kind: Exclude<QuickAddKind, "car">; icon: Icon }[] = [
  { kind: "fillUp", icon: GasPump },
  { kind: "reading", icon: Gauge },
  { kind: "mod", icon: Wrench },
  { kind: "cost", icon: Receipt },
];

/** A row of the menu: tall enough for a thumb, the whole width. */
const ROW = "h-14 w-full justify-start gap-3 px-2 text-base";

/**
 * The quick-add menu: what can be added for `car`, and a new car. With
 * `onChooseCar` it asks which of the `cars` first; in an empty garage (no
 * `car`) a new car is all there is. `onPick` gets what was picked, to open its
 * form; photos are picked and saved right here, then `onDismiss` runs.
 */
export function QuickAddMenu(props: {
  open: boolean;
  cars: Car[];
  car?: Car;
  onChooseCar?: (carId: number) => void;
  onPick: (kind: QuickAddKind) => void;
  onDismiss: () => void;
  /** Whether a form takes over from the menu: then the focus is the form's to place. */
  handingOver: boolean;
}) {
  const { t } = useTranslation();
  const { car, onChooseCar } = props;
  const forWhat = onChooseCar ? t("quickAdd.whichCar") : car && t("quickAdd.forCar", { car: carTitle(car) });
  return (
    <Sheet open={props.open} onOpenChange={(open) => !open && props.onDismiss()}>
      <SheetContent closeLabel={t("common.close")} onCloseAutoFocus={(event) => props.handingOver && event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>{t("quickAdd.title")}</SheetTitle>
          <SheetDescription>{forWhat || t("quickAdd.noCars")}</SheetDescription>
        </SheetHeader>
        {car && onChooseCar && (
          <PillSelect
            label={t("quickAdd.chooseCar")}
            value={String(car.id)}
            options={props.cars.map((each) => ({ value: String(each.id), label: carTitle(each) }))}
            onChange={(id) => onChooseCar(Number(id))}
            active
            className="mt-3 max-w-full"
          >
            {carTitle(car)}
          </PillSelect>
        )}
        <ul className="-mx-2 mt-3">
          {car &&
            FOR_A_CAR.map(({ kind, icon }) => (
              <li key={kind}>
                <Button variant="ghost" className={ROW} onClick={() => props.onPick(kind)}>
                  <RowLabel icon={icon}>{t(`quickAdd.add.${kind}`)}</RowLabel>
                </Button>
              </li>
            ))}
          {car && (
            <li>
              <AddPhotosButton
                variant="ghost"
                className={ROW}
                onPhotos={(photos) => addPhotos(car.id, undefined, photos).then(props.onDismiss, alertFailure(t("photos.saveFailed")))}
                onUnreadable={() => alert(t("photos.unreadable"))}
              >
                <RowLabel icon={Camera}>{t("quickAdd.add.photos")}</RowLabel>
              </AddPhotosButton>
            </li>
          )}
          {/* apart from the rest: the only one that is not about the car above */}
          <li className={cn(car && "mt-2 border-t pt-2")}>
            <Button variant="ghost" className={ROW} onClick={() => props.onPick("car")}>
              <RowLabel icon={CarIcon}>{t("quickAdd.add.car")}</RowLabel>
            </Button>
          </li>
        </ul>
      </SheetContent>
    </Sheet>
  );
}

function RowLabel(props: { icon: Icon; children: ReactNode }) {
  const RowIcon = props.icon;
  return (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted">
        <RowIcon className="h-5 w-5" />
      </span>
      <span className="min-w-0 truncate">{props.children}</span>
    </>
  );
}
