import { useCallback, useState } from "react";
import { paths, switchTo, type CarTab } from "@/app/router";
import { useCar } from "@/data/cars";
import { useCarMods } from "@/data/mods";
import { useCarPhotos } from "@/data/photos";
import { carTitle, type Car } from "@/domain/car";
import { today } from "@/domain/dates";
import { readingFor } from "@/domain/mileage";
import type { Mod } from "@/domain/mod";
import { DEFAULT_VIEW, categoriesOf, revealNew, withKnownCategory, type ModListView } from "@/domain/mod-list";
import { modsOverview, type CarSignals } from "@/domain/overview";
import { coverOf, type Photo } from "@/domain/photo";
import { MileageTab } from "@/features/mileage/MileageTab";
import { ReadingForm } from "@/features/mileage/ReadingForm";
import { useMileage } from "@/features/mileage/use-mileage";
import { ModForm } from "@/features/mods/ModForm";
import { CarGallery } from "@/features/photos/CarGallery";
import { ImportSheet } from "@/features/sheet/ImportSheet";
import { useFormat } from "@/i18n/use-format";
import { CarForm } from "./CarForm";
import { CarFrame } from "./CarFrame";
import { CarNotFound } from "./CarNotFound";
import { ModsTab } from "./ModsTab";
import { SummaryTab } from "./SummaryTab";

/** Which sheet is open, if any: the car's form, a modification's (new when `mod` is absent), a mileage reading's, or the spreadsheet import. */
type OpenForm = { kind: "none" } | { kind: "car" } | { kind: "mod"; mod?: Mod } | { kind: "reading" } | { kind: "import" };

/** A car, one tab at a time: its summary, its modifications, its mileage or its photos. */
export function CarScreen({ carId, tab }: { carId: number; tab: CarTab }) {
  const car = useCar(carId);
  const mods = useCarMods(carId);
  const photos = useCarPhotos(carId);
  if (car === undefined || mods === undefined || photos === undefined) return <main className="min-h-dvh" />;
  if (car === null) return <CarNotFound />;
  return <CarContent car={car} mods={mods} photos={photos} tab={tab} />;
}

/**
 * How the list of modifications is filtered and sorted, and the categories it
 * can be filtered by. A category that no modification has anymore is dropped
 * for good, so it doesn't come back by itself when one is added to it later.
 * A modification just added (by the form, the "+" or an import) is never
 * hidden by the filters that happen to be on: they are taken off instead.
 */
function useModListView(mods: readonly Mod[], locale: string) {
  const [stored, setView] = useState<ModListView>(DEFAULT_VIEW);
  const [known, setKnown] = useState(mods);
  const categories = categoriesOf(mods, locale);
  const view = withKnownCategory(stored, categories);
  if (view !== stored) setView(view);
  if (mods !== known) {
    setKnown(mods);
    const revealing = revealNew(view, known, mods);
    if (revealing !== view) setView(revealing);
  }
  return { view, setView, categories };
}

/** The car's tabs once the car, its modifications and its photos are loaded (the mileage hooks need the car). */
function CarContent(props: { car: Car; mods: Mod[]; photos: Photo[]; tab: CarTab }) {
  const format = useFormat();
  const { car, mods, photos, tab } = props;
  const [form, setForm] = useState<OpenForm>({ kind: "none" });
  const mileage = useMileage(car);
  const { view, setView, categories } = useModListView(mods, format.language);
  const closeForm = () => setForm({ kind: "none" });
  // the same function from one drawing to the next: every card of the list holds it
  const editMod = useCallback((mod: Mod) => setForm({ kind: "mod", mod }), []);
  const logReading = () => setForm({ kind: "reading" });
  const editCar = () => setForm({ kind: "car" });

  const title = carTitle(car);
  const signals: CarSignals = {
    overview: modsOverview(mods, today()),
    mileage: mileage && { reminder: mileage.reminder, outlook: mileage.outlook },
  };
  const photosOf = (mod: Mod | undefined) => (mod ? photos.filter((photo) => photo.modId === mod.id) : []);
  return (
    // the summary opens with the cover photo; the other tabs keep the name small and get to the point
    <CarFrame car={car} tab={tab} cover={tab === "summary" ? coverOf(car, photos) : undefined} onEdit={editCar}>
      {tab === "summary" && (
        <SummaryTab car={car} signals={signals} mileage={mileage} onOpenMod={editMod} onLog={logReading} onEdit={editCar} />
      )}
      {tab === "mods" && (
        <ModsTab
          mods={mods}
          photos={photos}
          coverId={car.coverPhotoId}
          mileage={mileage}
          view={view}
          categories={categories}
          onView={setView}
          onAdd={() => setForm({ kind: "mod" })}
          onEdit={editMod}
          onImport={() => setForm({ kind: "import" })}
          carName={title}
        />
      )}
      {tab === "mileage" && mileage && <MileageTab car={car} summary={mileage} mods={mods} />}
      {tab === "photos" && <CarGallery car={car} photos={photos} mods={mods} />}

      {form.kind === "car" && <CarForm car={car} onClose={closeForm} onDeleted={() => switchTo(paths.garage)} />}
      {form.kind === "mod" && (
        <ModForm
          carId={car.id}
          carName={title}
          mod={form.mod}
          mods={mods}
          photos={photosOf(form.mod)}
          readings={mileage ? mileage.readings : []}
          installReading={form.mod && mileage ? readingFor(mileage.readings, { modId: form.mod.id }) : undefined}
          onClose={closeForm}
        />
      )}
      {form.kind === "import" && <ImportSheet carId={car.id} carName={title} mods={mods} onClose={closeForm} />}
      {form.kind === "reading" && <ReadingForm carId={car.id} readings={mileage ? mileage.readings : []} onClose={closeForm} />}
    </CarFrame>
  );
}
