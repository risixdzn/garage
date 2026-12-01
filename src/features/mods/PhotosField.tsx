import { Camera, X } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { AddPhotosButton } from "@/features/photos/AddPhotosButton";
import { PhotoThumb } from "@/features/photos/PhotoThumb";
import { addPhotoDrafts, removePhoto, type ModFormFieldProps } from "./mod-form";

/** The modification's photos: the stored ones, the ones just picked, and a button for more. */
export function PhotosField({ form, update, onUnreadable }: ModFormFieldProps & { onUnreadable: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-1.5">
      <Label>{t("photos.title")}</Label>
      <p className="text-xs text-muted-foreground">{t("photos.formHint")}</p>
      {form.photos.length > 0 && (
        <ul className="mt-1 grid grid-cols-4 gap-2">
          {form.photos.map((photo, i) => (
            <li key={photo.key} className="relative aspect-square">
              <PhotoThumb
                id={photo.kind === "stored" ? `photo-${photo.id}-thumb` : `new-${photo.key}`}
                blob={photo.kind === "stored" ? photo.thumb : photo.draft.thumb}
                alt={photo.kind === "new" ? t("photos.pending") : t("photos.photoOf", { name: form.name })}
                className="h-full w-full"
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="absolute -right-1.5 -top-1.5 h-7 w-7 rounded-full border bg-background"
                aria-label={t("photos.remove", { n: String(i + 1) })}
                onClick={() => update((current) => removePhoto(current, photo.key))}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <AddPhotosButton
        variant="outline"
        size="sm"
        className="mt-1 justify-self-start"
        onPhotos={(drafts) => update((current) => addPhotoDrafts(current, drafts))}
        onUnreadable={onUnreadable}
      >
        <Camera className="h-4 w-4" /> {t("photos.add")}
      </AddPhotosButton>
    </div>
  );
}
