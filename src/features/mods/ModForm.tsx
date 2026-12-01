import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormSheet } from "@/components/FormSheet";
import { NameField } from "@/components/NameField";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Textarea } from "@/components/ui/textarea";
import { useSheet } from "@/components/ui/use-sheet";
import { deleteMod, saveMod } from "@/data/mods";
import { today } from "@/domain/dates";
import type { Reading } from "@/domain/mileage";
import { MOD_PRIORITIES, type Mod } from "@/domain/mod";
import type { Photo } from "@/domain/photo";
import { problem, problemText, type Problem } from "@/i18n/problem";
import { useFormat } from "@/i18n/use-format";
import { useSubmitOnce } from "@/lib/use-submit-once";
import { EstimateField } from "./EstimateField";
import { ExpensesField } from "./ExpensesField";
import { InstallMileageField } from "./InstallMileageField";
import { LinksField } from "./LinksField";
import { NeedsField } from "./NeedsField";
import { PhotosField } from "./PhotosField";
import { PRIORITY_ICONS } from "./priority-info";
import { TimelineField } from "./TimelineField";
import { initialModForm, installReadingOf, photoChanges, toModDraft, type ModFormState } from "./mod-form";
import { useModNames } from "./use-mod-names";

/**
 * Adds a modification to a car, or edits one when `mod` is given (with its
 * `photos` and `installReading`). `mods` are the car's, to pick the ones it
 * needs from; `readings` are the car's, to check the odometer against.
 */
export function ModForm(props: {
  carId: number;
  carName: string;
  mod?: Mod;
  mods: Mod[];
  photos: Photo[];
  installReading?: Reading;
  readings: Reading[];
  onClose: () => void;
}) {
  const { mod } = props;
  const { t } = useTranslation();
  const format = useFormat();
  const sheet = useSheet(props.onClose);
  const { submitting, submit } = useSubmitOnce();
  const [initialInstallKm] = useState(() => format.distanceToInput(props.installReading?.km));
  const [form, setForm] = useState<ModFormState>(() =>
    initialModForm({ mod, photos: props.photos, installKm: initialInstallKm, today: today(), locale: format.language }),
  );
  const [error, setError] = useState<Problem | null>(null);
  const names = useModNames();

  function save(event: FormEvent) {
    event.preventDefault();
    const result = toModDraft(form, format.language, names);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const { installReading: stored } = props;
    const installReading = installReadingOf(
      result.value,
      form.installKm,
      {
        readings: props.readings,
        editingId: stored?.id,
        today: today(),
        original: stored ? { text: initialInstallKm, km: stored.km } : undefined,
      },
      format,
    );
    if (!installReading.ok) {
      setError(installReading.error);
      return;
    }
    submit(async () => {
      await saveMod(props.carId, mod?.id, result.value, { photos: photoChanges(form), installReading: installReading.value });
      sheet.close();
    }).catch(() => setError(problem("modForm.errors.saveFailed")));
  }

  async function remove(existing: Mod) {
    if (!confirm(t("modForm.confirmDelete", { name: existing.name }))) return;
    try {
      await deleteMod(existing.id);
    } catch {
      setError(problem("modForm.errors.deleteFailed"));
      return;
    }
    sheet.close();
  }

  return (
    <FormSheet
      sheet={sheet}
      title={mod ? t("modForm.editTitle") : t("modForm.addTitle")}
      description={mod ? t("modForm.editDescription", { car: props.carName }) : t("modForm.addDescription", { car: props.carName })}
      editing={Boolean(mod)}
      onSubmit={save}
      error={error ? problemText(t, error) : ""}
      submitLabel={mod ? t("modForm.submitEdit") : t("modForm.submitAdd")}
      submitting={submitting}
      deleteLabel={t("modForm.delete")}
      onDelete={mod ? () => void remove(mod) : undefined}
      roomy
    >
      <Field id="mod-name" label={t("modForm.name")} description={t("modForm.nameHint")}>
        <Input
          id="mod-name"
          value={form.name}
          onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))}
          placeholder={t("modForm.namePlaceholder")}
          autoFocus={!mod}
        />
      </Field>
      <NameField
        id="mod-brand"
        label={t("modForm.brand")}
        description={t("modForm.brandHint")}
        placeholder={t("modForm.brandPlaceholder")}
        value={form.brand}
        names={names.brand}
        onChange={(brand) => setForm((current) => ({ ...current, brand }))}
      />
      <NameField
        id="mod-category"
        label={t("modForm.category")}
        description={t("modForm.categoryHint")}
        placeholder={t("modForm.categoryPlaceholder")}
        value={form.category}
        names={names.category}
        onChange={(category) => setForm((current) => ({ ...current, category }))}
      />
      <Field label={t("modForm.priority")} description={t("modForm.priorityHint")}>
        <Segmented
          label={t("modForm.priority")}
          value={form.priority}
          options={MOD_PRIORITIES.map((priority) => {
            const Icon = PRIORITY_ICONS[priority];
            return { value: priority, label: t(`priority.${priority}.label`), icon: <Icon className="h-4 w-4 shrink-0" /> };
          })}
          onChange={(priority) => setForm((current) => ({ ...current, priority }))}
        />
      </Field>
      <TimelineField form={form} update={setForm} />
      {form.status === "installed" && <InstallMileageField form={form} update={setForm} />}
      <ExpensesField form={form} update={setForm} labels={names.expenseLabel} />
      {form.status !== "planned" && <EstimateField form={form} update={setForm} />}
      <NeedsField form={form} update={setForm} mod={mod} mods={props.mods} />
      <LinksField form={form} update={setForm} labels={names.linkLabel} />
      <PhotosField form={form} update={setForm} onUnreadable={() => setError(problem("photos.unreadable"))} />
      <Field id="mod-notes" label={t("modForm.notes")} description={t("modForm.notesHint")}>
        <Textarea
          id="mod-notes"
          value={form.notes}
          onChange={(e) => setForm((current) => ({ ...current, notes: e.target.value }))}
          rows={3}
        />
      </Field>
    </FormSheet>
  );
}
