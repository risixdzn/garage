import { Bell } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

/** "Time to log the mileage", with the button to do it; shown when a reading is due. */
export function ReadingReminder(props: { reminder: { daysSince: number }; onLog: () => void }) {
  const { t } = useTranslation();
  const { daysSince } = props.reminder;
  return (
    <div className="flex items-start gap-3 rounded-lg border border-primary p-4" role="status">
      <Bell className="mt-0.5 h-5 w-5 shrink-0" weight="fill" />
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <p className="text-sm font-medium">{t("mileage.reminderTitle")}</p>
          <p className="text-xs text-muted-foreground">{t("mileage.reminderDays", { count: daysSince })}</p>
        </div>
        <Button size="sm" onClick={props.onLog}>
          {t("mileage.log")}
        </Button>
      </div>
    </div>
  );
}
