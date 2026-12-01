import { useTranslation } from "react-i18next";
import { CAR_TABS, carTabPath, type CarTab } from "@/app/router";
import { TabLinks } from "@/components/TabLinks";

const TAB_LABELS = {
  summary: "car.tabs.summary",
  mods: "car.tabs.mods",
  mileage: "car.tabs.mileage",
  photos: "car.tabs.photos",
} as const satisfies Record<CarTab, string>;

/** The tabs of a car, under its name. */
export function CarTabs(props: { carId: number; tab: CarTab }) {
  const { t } = useTranslation();
  return (
    <TabLinks
      label={t("car.tabs.label")}
      tabs={CAR_TABS.map((tab) => ({ tab, label: t(TAB_LABELS[tab]), href: carTabPath(props.carId, tab) }))}
      current={props.tab}
      className="mb-6"
    />
  );
}
