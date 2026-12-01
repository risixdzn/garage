import { useState } from "react";
import { Camera, Images } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Empty } from "@/components/ui/empty";
import { addPhotos } from "@/data/photos";
import type { Car } from "@/domain/car";
import type { Mod } from "@/domain/mod";
import type { Photo } from "@/domain/photo";
import { alertFailure } from "@/lib/alert-failure";
import { AddPhotosButton } from "./AddPhotosButton";
import { PhotoThumb } from "./PhotoThumb";
import { PhotoViewer } from "./PhotoViewer";
import { usePhotoActions } from "./use-photo-actions";

/** All of a car's photos, its own and its modifications', as a grid with a button to add more. */
export function CarGallery(props: { car: Car; photos: Photo[]; mods: Mod[] }) {
  const { t } = useTranslation();
  const { car, photos } = props;
  const [viewing, setViewing] = useState<number | null>(null);
  const actions = usePhotoActions(car.id);
  const modName = (photo: Photo) => props.mods.find((mod) => mod.id === photo.modId)?.name;
  const captionOf = (photo: Photo) => {
    const name = modName(photo);
    return name ? t("photos.photoOf", { name }) : t("photos.carPhoto");
  };
  const add = (
    <AddPhotosButton
      variant="outline"
      size="sm"
      onPhotos={(drafts) => addPhotos(car.id, undefined, drafts).catch(alertFailure(t("photos.saveFailed")))}
      onUnreadable={() => alert(t("photos.unreadable"))}
    >
      <Camera className="h-4 w-4" /> {t("photos.add")}
    </AddPhotosButton>
  );

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold">{t("photos.title")}</h2>
        {photos.length > 0 && add}
      </div>
      {photos.length === 0 ? (
        <Empty icon={<Images className="h-6 w-6" />} title={t("photos.addFirst")} description={t("photos.emptyCar")}>
          {add}
        </Empty>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((photo, i) => (
            <li key={photo.id} className="aspect-square">
              <PhotoThumb
                id={`photo-${photo.id}-thumb`}
                blob={photo.thumb}
                alt={captionOf(photo)}
                className="h-full w-full"
                onClick={() => setViewing(i)}
              />
            </li>
          ))}
        </ul>
      )}
      {viewing !== null && (
        <PhotoViewer
          photos={photos}
          start={viewing}
          captionOf={captionOf}
          coverId={car.coverPhotoId}
          onSetCover={actions.makeCover}
          onDelete={actions.remove}
          onClose={() => setViewing(null)}
        />
      )}
    </section>
  );
}
