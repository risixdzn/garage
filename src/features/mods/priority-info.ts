import { CaretDoubleUp, CaretDown, Equals, type Icon } from "@phosphor-icons/react";
import type { ModPriority } from "@/domain/mod";

/** The icon for each priority; its words are in the translations under "priority". */
export const PRIORITY_ICONS: Record<ModPriority, Icon> = {
  low: CaretDown,
  medium: Equals,
  high: CaretDoubleUp,
};
