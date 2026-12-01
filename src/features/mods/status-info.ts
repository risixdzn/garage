import { CheckCircle, Lightbulb, Package, type Icon } from "@phosphor-icons/react";
import type { ModStatus } from "@/domain/mod";

/** The icon for each step; its words are in the translations under "status". */
export const STATUS_ICONS: Record<ModStatus, Icon> = {
  planned: Lightbulb,
  bought: Package,
  installed: CheckCircle,
};
