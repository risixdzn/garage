import { cn } from "@/lib/utils";
import { useObjectUrl } from "./use-object-url";

/** A small square picture from a blob, for grids and rows. */
/** `id` names the picture, so a re-read of the same photo does not cost a new address. */
export function PhotoThumb(props: { id: string; blob: Blob; alt: string; className?: string; onClick?: () => void }) {
  const url = useObjectUrl(props.id, props.blob);
  const image = <img src={url} alt={props.alt} className="h-full w-full object-cover" draggable={false} />;
  if (!props.onClick) return <div className={cn("overflow-hidden rounded-md bg-muted", props.className)}>{image}</div>;
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={cn(
        "overflow-hidden rounded-md bg-muted touch-manipulation focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        props.className,
      )}
    >
      {image}
    </button>
  );
}
