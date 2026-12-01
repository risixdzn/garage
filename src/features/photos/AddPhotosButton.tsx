import { useRef, useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { PhotoDraft } from "@/domain/photo";
import { preparePhoto } from "@/lib/image";

/**
 * Opens the phone's photo picker (camera or library) and hands back the chosen
 * photos already shrunk, one at a time (decoding several phone photos at once can
 * run a phone out of memory). A file that is not a readable image is skipped and
 * `onUnreadable` says so; what `onPhotos` does with the rest, and its failures,
 * are the caller's.
 */
export function AddPhotosButton(
  props: { onPhotos: (photos: PhotoDraft[]) => void | Promise<void>; onUnreadable: () => void; children: ReactNode } & Pick<
    ButtonProps,
    "variant" | "size" | "className"
  >,
) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pick(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    const photos: PhotoDraft[] = [];
    let skipped = false;
    for (const file of Array.from(files)) {
      try {
        photos.push(await preparePhoto(file));
      } catch (error) {
        console.error(error);
        skipped = true;
      }
    }
    try {
      if (skipped) props.onUnreadable();
      if (photos.length > 0) await props.onPhotos(photos);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <>
      <Button
        type="button"
        variant={props.variant}
        size={props.size}
        className={props.className}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {props.children}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => void pick(e.target.files)}
      />
    </>
  );
}
