import { useCar } from "@/data/cars";
import { useCarReadings } from "@/data/mileage";
import { useCarMods } from "@/data/mods";
import { useCarPhotos } from "@/data/photos";
import { carTitle } from "@/domain/car";
import { readingFor } from "@/domain/mileage";
import type { Mod } from "@/domain/mod";
import { ModForm } from "./ModForm";

/**
 * The form of a modification, opened from outside its car's screen: it reads
 * what the form needs of the car (its name, its other modifications, photos and
 * readings) and opens once those are there.
 */
export function EditModSheet(props: { mod: Mod; onClose: () => void }) {
  const { carId } = props.mod;
  const car = useCar(carId);
  const mods = useCarMods(carId);
  const photos = useCarPhotos(carId);
  const readings = useCarReadings(carId);
  if (!car || !mods || !photos || !readings) return null;
  return (
    <ModForm
      carId={carId}
      carName={carTitle(car)}
      mod={props.mod}
      mods={mods}
      photos={photos.filter((photo) => photo.modId === props.mod.id)}
      readings={readings}
      installReading={readingFor(readings, { modId: props.mod.id })}
      onClose={props.onClose}
    />
  );
}
