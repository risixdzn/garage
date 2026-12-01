import { ArrowsClockwise, Plus, SlidersHorizontal, Trash } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { ImportPreview } from "@/domain/takeout";
import { cn } from "@/lib/utils";
import { summaryLines, type Change } from "./import-summary";

const ICONS: Record<Change, typeof Plus> = { added: Plus, updated: ArrowsClockwise, removed: Trash, also: SlidersHorizontal };

/**
 * What an import changes, in words: "New: 3 modifications, 2 photos", one line
 * per thing that happens, and the photos left out for lack of their pictures.
 * What is deleted stands out. `nothing` is said when no line has anything.
 */
export function ChangeSummary({ preview, nothing }: { preview: ImportPreview; nothing: string }) {
  const { t } = useTranslation();
  const lines = summaryLines(preview);
  return (
    <>
      {lines.length === 0 && <p>{nothing}</p>}
      <ul className="grid gap-1.5 empty:hidden">
        {lines.map(({ change, counts }) => {
          const Icon = ICONS[change];
          return (
            <li key={change} className={cn("flex items-start gap-2", change === "removed" && "font-medium text-foreground")}>
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0">
                {t(`takeout.summary.${change}`, {
                  what: counts.map(({ kind, count }) => t(`takeout.kinds.${kind}`, { count })).join(", "),
                })}
              </span>
            </li>
          );
        })}
      </ul>
      {preview.missingPhotos > 0 && <p>{t("takeout.summary.missingPhotos", { count: preview.missingPhotos })}</p>}
    </>
  );
}
