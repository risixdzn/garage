import { Garage, GearSix, Plus, Wallet } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { paths } from "./router";

export type Tab = "garage" | "expenses" | "settings";

const TABS = [
  { id: "garage", label: "nav.garage", href: paths.garage, icon: Garage },
  { id: "expenses", label: "nav.expenses", href: paths.expenses(), icon: Wallet },
  { id: "settings", label: "nav.settings", href: paths.settings, icon: GearSix },
] as const;

/** The floating bar at the bottom of every screen, within reach of the thumb, with the "+" that adds things beside it. Icons only; the names are for screen readers. */
export function BottomNav(props: { active: Tab; onAdd: () => void }) {
  const { t } = useTranslation();
  const activeIndex = TABS.findIndex((tab) => tab.id === props.active);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-40 flex justify-center">
      {/* on the narrowest phones the bar moves left by half the "+" beside it, so the "+" stays on screen */}
      <div className="pointer-events-auto relative max-[359px]:-translate-x-8">
        <nav aria-label={t("nav.main")} className="relative flex rounded-full border bg-background p-1">
          {/* the highlight that slides under the active tab */}
          <span
            aria-hidden
            className="absolute left-1 top-1 h-12 w-16 rounded-full bg-primary transition-transform duration-300 ease-out"
            style={{ transform: `translateX(${activeIndex * 100}%)` }}
          />
          {TABS.map((tab) => (
            <TabLink key={tab.id} tab={tab} active={tab.id === props.active} />
          ))}
        </nav>
        <AddButton onClick={props.onAdd} />
      </div>
    </div>
  );
}

function TabLink({ tab, active }: { tab: (typeof TABS)[number]; active: boolean }) {
  const { t } = useTranslation();
  const Icon = tab.icon;
  return (
    <a
      href={tab.href}
      aria-current={active ? "page" : undefined}
      aria-label={t(tab.label)}
      title={t(tab.label)}
      className={cn(
        "relative flex h-12 w-16 items-center justify-center rounded-full transition-colors duration-300 touch-manipulation focus-visible:outline-none",
        active ? "text-primary-foreground" : "text-muted-foreground",
      )}
    >
      <Icon className="h-6 w-6" weight={active ? "fill" : "regular"} />
    </a>
  );
}

function AddButton(props: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      onClick={props.onClick}
      aria-label={t("quickAdd.open")}
      title={t("quickAdd.open")}
      className="absolute left-full top-0 ml-2 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform active:scale-95 touch-manipulation focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <Plus className="h-6 w-6" weight="bold" />
    </button>
  );
}
