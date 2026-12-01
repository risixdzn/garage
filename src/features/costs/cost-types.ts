import {
  Bank,
  Drop,
  GasPump,
  IdentificationCard,
  Receipt,
  RoadHorizon,
  ShieldCheck,
  Siren,
  Wrench,
  type Icon,
} from "@phosphor-icons/react";
import type { CostType } from "@/domain/costs";

/** The icon for each kind of cost; its name is in the translations under "costType". */
export const COST_TYPE_ICONS: Record<CostType, Icon> = {
  fuel: GasPump,
  insurance: ShieldCheck,
  tax: Bank,
  licensing: IdentificationCard,
  maintenance: Wrench,
  parking: RoadHorizon,
  wash: Drop,
  fines: Siren,
  other: Receipt,
};
