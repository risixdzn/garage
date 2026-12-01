import { useTranslation } from "react-i18next";
import { MOD_STATUSES, type ModStatus, type StepDates } from "@/domain/mod";
import { nextStatus, reached } from "@/domain/timeline";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { STATUS_ICONS } from "./status-info";

/** Planned → Bought → Installed as three dots on a line, with the day each step happened. */
export function ModTimeline(props: { status: ModStatus; dates: StepDates }) {
  const { t } = useTranslation();
  return (
    <ol className="grid grid-cols-3" aria-label={t("modCard.timeline")}>
      {MOD_STATUSES.map((step) => {
        const next = nextStatus(step);
        return (
          <TimelineStep
            key={step}
            step={step}
            done={reached(step, props.status)}
            current={step === props.status}
            nextDone={next !== undefined && reached(next, props.status)}
            isLast={next === undefined}
            day={props.dates[step]}
          />
        );
      })}
    </ol>
  );
}

function TimelineStep(props: { step: ModStatus; done: boolean; current: boolean; nextDone: boolean; isLast: boolean; day?: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const Icon = STATUS_ICONS[props.step];
  let dayText = t("modCard.notYet");
  if (props.done) dayText = props.day ? format.day(props.day) : t("modCard.noDate");
  return (
    <li className="min-w-0" aria-current={props.current ? "step" : undefined}>
      <div className="flex items-center">
        <span
          className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border",
            props.done ? "border-primary bg-primary text-primary-foreground" : "border-dashed text-muted-foreground",
          )}
        >
          <Icon className="h-3.5 w-3.5" weight={props.done ? "fill" : "regular"} />
        </span>
        {!props.isLast && <span className={cn("h-px flex-1", props.nextDone ? "bg-primary" : "bg-border")} />}
      </div>
      <p className={cn("mt-1.5 text-xs font-medium", !props.done && "text-muted-foreground")}>{t(`status.${props.step}.label`)}</p>
      <p className="text-xs text-muted-foreground">{dayText}</p>
    </li>
  );
}
