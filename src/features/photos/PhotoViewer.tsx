import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { CaretLeft, CaretRight, Star, Trash, X } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { Photo } from "@/domain/photo";
import { cn } from "@/lib/utils";
import { useObjectUrl } from "./use-object-url";

/**
 * One photo at a time, full screen, with a way to the previous and next ones.
 * Swiping left or right also moves between them.
 */
export function PhotoViewer(props: {
  photos: Photo[];
  start: number;
  /** A line under the photo: which modification it belongs to, or that it is of the car. */
  captionOf: (photo: Photo) => string;
  coverId?: number;
  onSetCover?: (photo: Photo) => void;
  onDelete: (photo: Photo) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { photos, onClose } = props;
  const [rawIndex, setIndex] = useState(props.start);
  // a deleted last photo leaves the index past the end
  const index = Math.min(rawIndex, photos.length - 1);
  const photo = photos[index];
  const url = useObjectUrl(photo ? `photo-${photo.id}-full` : "", photo?.full);
  const go = (step: number) => setIndex(Math.min(photos.length - 1, Math.max(0, index + step)));
  const swipe = useSwipe(
    () => go(1),
    () => go(-1),
  );

  // all photos gone (deleted) → nothing left to show
  useEffect(() => {
    if (photos.length === 0) onClose();
  }, [photos.length, onClose]);
  if (!photo) return null;

  const isCover = photo.id === props.coverId;
  const { onSetCover } = props;
  return (
    <Dialog.Root open onOpenChange={(open) => !open && props.onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black" />
        <Dialog.Content
          className="fixed inset-0 z-50 flex flex-col bg-black text-white focus:outline-none"
          aria-describedby={undefined}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") go(1);
            if (e.key === "ArrowLeft") go(-1);
          }}
        >
          <Dialog.Title className="sr-only">{t("photos.viewer")}</Dialog.Title>
          <header className="flex items-center justify-between px-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
            <span className="px-2 text-sm tabular-nums text-white/80">
              {t("photos.counter", { index: index + 1, count: props.photos.length })}
            </span>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 hover:text-white" aria-label={t("photos.close")}>
                <X className="h-5 w-5" />
              </Button>
            </Dialog.Close>
          </header>

          <div className="relative flex min-h-0 flex-1 items-center justify-center" {...swipe}>
            {url && <img src={url} alt={props.captionOf(photo)} className="max-h-full max-w-full object-contain" draggable={false} />}
            <ArrowButton side="left" hidden={index === 0} label={t("photos.previous")} onClick={() => go(-1)} />
            <ArrowButton side="right" hidden={index >= props.photos.length - 1} label={t("photos.next")} onClick={() => go(1)} />
          </div>

          <footer className="grid gap-3 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3">
            <p className="text-center text-sm text-white/80">{props.captionOf(photo)}</p>
            <div className="flex justify-center gap-2">
              {onSetCover && (
                <Button
                  variant="outline"
                  size="sm"
                  className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
                  disabled={isCover}
                  onClick={() => onSetCover(photo)}
                >
                  <Star className="h-4 w-4" weight={isCover ? "fill" : "regular"} /> {isCover ? t("photos.isCover") : t("photos.setCover")}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
                onClick={() => props.onDelete(photo)}
              >
                <Trash className="h-4 w-4" /> {t("photos.delete")}
              </Button>
            </div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ArrowButton(props: { side: "left" | "right"; hidden: boolean; label: string; onClick: () => void }) {
  const Icon = props.side === "left" ? CaretLeft : CaretRight;
  return (
    <button
      type="button"
      aria-label={props.label}
      onClick={props.onClick}
      className={cn(
        "absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white touch-manipulation focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white",
        props.side === "left" ? "left-2" : "right-2",
        props.hidden && "invisible",
      )}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}

const SWIPE_MIN_PX = 40;

/** Touch handlers that call `onLeft` for a swipe to the left (next) and `onRight` for one to the right. A mostly vertical drag is not a swipe. */
function useSwipe(onLeft: () => void, onRight: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (!start.current) return;
      const dx = e.changedTouches[0].clientX - start.current.x;
      const dy = e.changedTouches[0].clientY - start.current.y;
      start.current = null;
      if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) <= Math.abs(dy)) return;
      if (dx < 0) onLeft();
      else onRight();
    },
  };
}
