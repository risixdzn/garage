import { useTranslation } from "react-i18next";
import { deletePhotos, setCoverPhoto } from "@/data/photos";
import type { Photo } from "@/domain/photo";
import { alertFailure } from "@/lib/alert-failure";

/** Delete (after asking) and make-cover, with their failure messages, for any screen that shows photos. */
export function usePhotoActions(carId: number) {
  const { t } = useTranslation();
  return {
    remove: (photo: Photo) => {
      if (!confirm(t("photos.confirmDelete"))) return;
      deletePhotos([photo.id]).catch(alertFailure(t("photos.deleteFailed")));
    },
    makeCover: (photo: Photo) => {
      setCoverPhoto(carId, photo.id).catch(alertFailure(t("photos.coverFailed")));
    },
  };
}
