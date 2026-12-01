import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormSheet } from "@/components/FormSheet";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useSheet } from "@/components/ui/use-sheet";
import { setServiceInterval } from "@/data/mileage";
import type { ServiceInterval } from "@/domain/mileage";
import { problem, problemText, type Problem } from "@/i18n/problem";
import { useFormat } from "@/i18n/use-format";
import { useSubmitOnce } from "@/lib/use-submit-once";
import { toInterval, type IntervalFormValues } from "./mileage-forms";

/** Sets how often the car should be serviced. */
export function IntervalForm(props: { carId: number; interval: ServiceInterval; onClose: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const sheet = useSheet(props.onClose);
  const { submitting, submit } = useSubmitOnce();
  const { everyKm } = props.interval;
  const [initialKm] = useState(() => format.distanceToInput(everyKm));
  const [values, setValues] = useState<IntervalFormValues>({
    everyKm: initialKm,
    everyMonths: props.interval.everyMonths === undefined ? "" : String(props.interval.everyMonths),
  });
  const [error, setError] = useState<Problem | null>(null);

  function save(event: FormEvent) {
    event.preventDefault();
    const result = toInterval(values, format, everyKm === undefined ? undefined : { text: initialKm, km: everyKm });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    submit(async () => {
      await setServiceInterval(props.carId, result.value);
      sheet.close();
    }).catch(() => setError(problem("service.errors.saveFailed")));
  }

  return (
    <FormSheet
      sheet={sheet}
      title={t("service.intervalForm.title")}
      description={t("service.intervalForm.description")}
      editing
      onSubmit={save}
      error={error ? problemText(t, error) : ""}
      submitLabel={t("service.intervalForm.submit")}
      submitting={submitting}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field id="interval-km" label={t("service.intervalForm.everyKm", { unit: format.distanceUnit })}>
          <Input
            id="interval-km"
            value={values.everyKm}
            onChange={(e) => setValues({ ...values, everyKm: e.target.value })}
            inputMode="numeric"
          />
        </Field>
        <Field id="interval-months" label={t("service.intervalForm.everyMonths")}>
          <Input
            id="interval-months"
            value={values.everyMonths}
            onChange={(e) => setValues({ ...values, everyMonths: e.target.value })}
            inputMode="numeric"
          />
        </Field>
      </div>
    </FormSheet>
  );
}
