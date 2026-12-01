import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormSheet } from "@/components/FormSheet";
import { DateInput } from "@/components/ui/date-input";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSheet } from "@/components/ui/use-sheet";
import { deleteService, saveService } from "@/data/mileage";
import { today } from "@/domain/dates";
import { readingFor, type Reading, type Service } from "@/domain/mileage";
import { problem, problemText, type Problem } from "@/i18n/problem";
import { useFormat } from "@/i18n/use-format";
import { useSubmitOnce } from "@/lib/use-submit-once";
import { toServiceDraft, type ServiceFormValues } from "./mileage-forms";

/** Logs a service, or corrects one when `service` is given. */
export function ServiceForm(props: { carId: number; service?: Service; readings: Reading[]; onClose: () => void }) {
  const { service } = props;
  const { t } = useTranslation();
  const format = useFormat();
  const sheet = useSheet(props.onClose);
  const { submitting, submit } = useSubmitOnce();
  const linked = service ? readingFor(props.readings, { serviceId: service.id }) : undefined;
  const [initialOdometer] = useState(() => format.distanceToInput(service?.km));
  const [values, setValues] = useState<ServiceFormValues>({
    date: service?.date ?? today(),
    odometer: initialOdometer,
    notes: service?.notes ?? "",
  });
  const [error, setError] = useState<Problem | null>(null);
  const set = (change: Partial<ServiceFormValues>) => setValues((current) => ({ ...current, ...change }));

  function save(event: FormEvent) {
    event.preventDefault();
    const context = {
      readings: props.readings,
      editingId: linked?.id,
      today: today(),
      original: service?.km === undefined ? undefined : { text: initialOdometer, km: service.km },
    };
    const result = toServiceDraft(values, context, format);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    submit(async () => {
      await saveService(props.carId, service?.id, result.value);
      sheet.close();
    }).catch(() => setError(problem("service.errors.saveFailed")));
  }

  async function remove(existing: Service) {
    if (!confirm(t("service.form.confirmDelete"))) return;
    try {
      await deleteService(existing.id);
    } catch {
      setError(problem("service.errors.deleteFailed"));
      return;
    }
    sheet.close();
  }

  return (
    <FormSheet
      sheet={sheet}
      title={service ? t("service.form.editTitle") : t("service.form.addTitle")}
      description={t("service.form.description")}
      editing={Boolean(service)}
      onSubmit={save}
      error={error ? problemText(t, error) : ""}
      submitLabel={service ? t("service.form.submitEdit") : t("service.form.submitAdd")}
      submitting={submitting}
      deleteLabel={t("service.form.delete")}
      onDelete={service ? () => void remove(service) : undefined}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field id="service-date" label={t("service.form.date")}>
          <DateInput
            id="service-date"
            value={values.date}
            onChange={(e) => set({ date: e.target.value })}
            emptyText={t("common.addDate")}
          />
        </Field>
        <Field id="service-km" label={t("service.form.odometer", { unit: format.distanceUnit })}>
          <Input
            id="service-km"
            value={values.odometer}
            onChange={(e) => set({ odometer: e.target.value })}
            inputMode="numeric"
            placeholder="0"
          />
        </Field>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">{t("service.form.odometerHint")}</p>
      <Field id="service-notes" label={t("service.form.notes")}>
        <Textarea
          id="service-notes"
          value={values.notes}
          onChange={(e) => set({ notes: e.target.value })}
          rows={2}
          placeholder={t("service.form.notesPlaceholder")}
        />
      </Field>
    </FormSheet>
  );
}
