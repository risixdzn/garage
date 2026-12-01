import { useTranslation } from "react-i18next";
import { DateInput } from "@/components/ui/date-input";
import { Label } from "@/components/ui/label";
import { today } from "@/domain/dates";
import { MOD_STATUSES, type ModStatus } from "@/domain/mod";
import { reached } from "@/domain/timeline";
import { cn } from "@/lib/utils";
import { chooseStatus, setStepDate, type ModFormFieldProps } from "./mod-form";
import { STATUS_ICONS } from "./status-info";

/** The three steps as a list: tap the step the modification is at; each step it has passed has a date. */
export function TimelineField({ form, update }: ModFormFieldProps) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-1.5">
      <Label>{t("modForm.timeline")}</Label>
      <p className="text-xs text-muted-foreground">{t("modForm.timelineHint")}</p>
      <ol className="mt-1 rounded-md border" role="radiogroup" aria-label={t("modForm.statusGroup")}>
        {MOD_STATUSES.map((step, i) => (
          <StepRow
            key={step}
            step={step}
            first={i === 0}
            done={reached(step, form.status)}
            current={step === form.status}
            day={form.dates[step] || ""}
            onChoose={() => update((current) => chooseStatus(current, step, today()))}
            onDay={(day) => update((current) => setStepDate(current, step, day))}
          />
        ))}
      </ol>
    </div>
  );
}

function StepRow(props: {
  step: ModStatus;
  first: boolean;
  done: boolean;
  current: boolean;
  day: string;
  onChoose: () => void;
  onDay: (day: string) => void;
}) {
  const { t } = useTranslation();
  const Icon = STATUS_ICONS[props.step];
  const label = t(`status.${props.step}.label`);
  let hint = t("modForm.stepNotYet");
  if (props.current) hint = t(`status.${props.step}.hint`);
  else if (props.done) hint = t("modForm.stepDone");
  // flex-wrap: on a narrow phone the date drops under the step instead of pushing the sheet wider
  return (
    <li className={cn("flex flex-wrap items-center gap-3 p-2.5", !props.first && "border-t")}>
      <button
        type="button"
        role="radio"
        aria-checked={props.current}
        aria-label={label}
        onClick={props.onChoose}
        className="flex min-w-[9rem] flex-1 items-center gap-3 text-left touch-manipulation focus-visible:outline-none"
      >
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border",
            props.done ? "border-primary bg-primary text-primary-foreground" : "border-dashed text-muted-foreground",
            props.current && "ring-1 ring-ring ring-offset-2 ring-offset-background",
          )}
        >
          <Icon className="h-4 w-4" weight={props.done ? "fill" : "regular"} />
        </span>
        <span className="min-w-0">
          <span className={cn("block text-sm font-medium", !props.done && "text-muted-foreground")}>{label}</span>
          <span className="block text-xs text-muted-foreground">{hint}</span>
        </span>
      </button>
      {props.done && (
        <DateInput
          value={props.day}
          onChange={(e) => props.onDay(e.target.value)}
          aria-label={t(`modForm.stepDate.${props.step}`)}
          emptyText={t("common.addDate")}
          className="w-[9.75rem] shrink-0"
        />
      )}
    </li>
  );
}
