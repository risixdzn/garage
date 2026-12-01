import type { Photo } from "@/domain/photo";
import { cn } from "@/lib/utils";
import { useObjectUrl } from "./use-object-url";

/** A wide picture of the car, for the top of its screen and its card in the garage. */
export function CoverBanner(props: { photo: Photo; alt: string; className?: string }) {
  const url = useObjectUrl(`photo-${props.photo.id}-full`, props.photo.full);
  return (
    <div className={cn("aspect-video w-full overflow-hidden bg-muted", props.className)}>
      <img src={url} alt={props.alt} className="h-full w-full object-cover" draggable={false} />
    </div>
  );
}
