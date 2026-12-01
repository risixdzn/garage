import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormSheet } from "@/components/FormSheet";
import { DateInput } from "@/components/ui/date-input";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useSheet } from "@/components/ui/use-sheet";
import { deleteReading, saveReading } from "@/data/mileage";
import { today } from "@/domain/dates";
import type { Reading } from "@/domain/mileage";
import { problem, problemText, type Problem } from "@/i18n/problem";
import { useFormat } from "@/i18n/use-format";
import { useSubmitOnce } from "@/lib/use-submit-once";
import { checkOdometer } from "./mileage-forms";

/**
 * Logs what the odometer shows, or corrects a reading when `reading` is given.
 * `carName` is for where the form opens away from the car's own screens: then it says which car.
 */
export function ReadingForm(props: { carId: number; carName?: string; reading?: Reading; readings: Reading[]; onClose: () => void }) {
  const { reading } = props;
  const { t } = useTranslation();
  const format = useFormat();
  const sheet = useSheet(props.onClose);
  const { submitting, submit } = useSubmitOnce();
  const [date, setDate] = useState(reading?.date ?? today());
  const [initialText] = useState(() => format.distanceToInput(reading?.km));
  const [odometer, setOdometer] = useState(initialText);
  const [error, setError] = useState<Problem | null>(null);

  function save(event: FormEvent) {
    event.preventDefault();
    const context = {
      readings: props.readings,
      editingId: reading?.id,
      today: today(),
      original: reading ? { text: initialText, km: reading.km } : undefined,
    };
    const result = checkOdometer(odometer, date, context, format);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const draft = result.value;
    submit(async () => {
      await saveReading(props.carId, reading?.id, draft);
      sheet.close();
    }).catch(() => setError(problem("mileage.errors.saveFailed")));
  }

  async function remove(existing: Reading) {
    if (!confirm(t("mileage.readingForm.confirmDelete"))) return;
    try {
      await deleteReading(existing.id);
    } catch {
      setError(problem("mileage.errors.deleteFailed"));
      return;
    }
    sheet.close();
  }

  return (
    <FormSheet
      sheet={sheet}
      title={reading ? t("mileage.readingForm.editTitle") : t("mileage.readingForm.addTitle")}
      description={props.carName ? t("mileage.readingForm.descriptionFor", { car: props.carName }) : t("mileage.readingForm.description")}
      editing={Boolean(reading)}
      onSubmit={save}
      error={error ? problemText(t, error) : ""}
      submitLabel={reading ? t("mileage.readingForm.submitEdit") : t("mileage.readingForm.submitAdd")}
      submitting={submitting}
      deleteLabel={t("mileage.readingForm.delete")}
      onDelete={reading ? () => void remove(reading) : undefined}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field id="reading-date" label={t("mileage.readingForm.date")}>
          <DateInput id="reading-date" value={date} onChange={(e) => setDate(e.target.value)} emptyText={t("common.addDate")} />
        </Field>
        <Field id="reading-km" label={t("mileage.readingForm.odometer", { unit: format.distanceUnit })}>
          <Input
            id="reading-km"
            value={odometer}
            onChange={(e) => setOdometer(e.target.value)}
            inputMode="numeric"
            placeholder="0"
            autoFocus={!reading}
          />
        </Field>
      </div>
    </FormSheet>
  );
}
