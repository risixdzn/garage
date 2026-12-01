import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormSheet } from "@/components/FormSheet";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useSheet } from "@/components/ui/use-sheet";
import { advanceMod } from "@/data/mods";
import { today } from "@/domain/dates";
import type { Reading } from "@/domain/mileage";
import type { Mod } from "@/domain/mod";
import { checkOptionalOdometer } from "@/features/mileage/mileage-forms";
import { problem, problemText, type Problem } from "@/i18n/problem";
import { useFormat } from "@/i18n/use-format";
import { useSubmitOnce } from "@/lib/use-submit-once";

/** Marks a modification as installed today, with the odometer if the person has it at hand. */
export function InstallSheet(props: { mod: Mod; readings: Reading[]; onClose: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const sheet = useSheet(props.onClose);
  const { submitting, submit } = useSubmitOnce();
  const [odometer, setOdometer] = useState("");
  const [error, setError] = useState<Problem | null>(null);

  function save(event: FormEvent) {
    event.preventDefault();
    const day = today();
    const reading = checkOptionalOdometer(odometer, day, { readings: props.readings, today: day }, format);
    if (!reading.ok) {
      setError(reading.error);
      return;
    }
    submit(async () => {
      await advanceMod(props.mod, day, reading.value?.km);
      sheet.close();
    }).catch(() => setError(problem("modCard.advanceFailed")));
  }

  return (
    <FormSheet
      sheet={sheet}
      title={t("modCard.installTitle")}
      description={t("modCard.installDescription")}
      editing={false}
      onSubmit={save}
      error={error ? problemText(t, error) : ""}
      submitLabel={t("modCard.installConfirm")}
      submitting={submitting}
    >
      <Field id="install-km" label={t("modForm.installKm", { unit: format.distanceUnit })} className="max-w-[14rem]">
        <Input
          id="install-km"
          value={odometer}
          onChange={(e) => setOdometer(e.target.value)}
          inputMode="numeric"
          placeholder="0"
          autoFocus
        />
      </Field>
    </FormSheet>
  );
}
