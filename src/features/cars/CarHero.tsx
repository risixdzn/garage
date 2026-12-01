import { useTranslation } from "react-i18next";
import { carSubtitle, carTitle, type Car } from "@/domain/car";
import type { Photo } from "@/domain/photo";
import { CoverBanner } from "@/features/photos/CoverBanner";

/** The car's cover photo as a wide banner with its name over it. */
export function CarHero(props: { car: Car; cover: Photo }) {
  const { t } = useTranslation();
  const title = carTitle(props.car);
  const subtitle = carSubtitle(props.car);
  return (
    <div className="relative mb-4 overflow-hidden rounded-lg">
      <CoverBanner photo={props.cover} alt={t("photos.coverAlt", { name: title })} className="aspect-[2/1]" />
      {/* the name reads over any picture: a shade that deepens towards the bottom, white text on it */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-4 pb-3 pt-12 text-white">
        <h1 className="line-clamp-2 break-words font-display text-2xl font-bold leading-tight tracking-tight">{title}</h1>
        {subtitle && <p className="truncate text-sm text-white/80">{subtitle}</p>}
      </div>
    </div>
  );
}
