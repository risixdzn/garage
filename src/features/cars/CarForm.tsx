import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormSection, FormSheet } from "@/components/FormSheet";
import { DateInput } from "@/components/ui/date-input";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Suggestions } from "@/components/ui/suggestions";
import { Textarea } from "@/components/ui/textarea";
import { useSheet } from "@/components/ui/use-sheet";
import { deleteCar, saveCar } from "@/data/cars";
import { useTerms } from "@/data/terms";
import { carTitle, type Car } from "@/domain/car";
import { knownName, namesByKind, suggest, togglePick } from "@/domain/terms";
import { problem, problemText, type Problem } from "@/i18n/problem";
import { useFormat } from "@/i18n/use-format";
import { useSubmitOnce } from "@/lib/use-submit-once";
import { carFormValues, cleanYear, toCarDraft, type CarFormValues } from "./car-form";

/** Adds a car, or edits one when `car` is given. After deleting the car from here, `onDeleted` runs (or `onClose` if not given). */
export function CarForm(props: { car?: Car; onClose: () => void; onDeleted?: () => void }) {
  const { car } = props;
  const { t } = useTranslation();
  const format = useFormat();
  const sheet = useSheet(props.onClose);
  const { submitting, submit } = useSubmitOnce();
  const [values, setValues] = useState<CarFormValues>(() => carFormValues(car, format.language));
  const [error, setError] = useState<Problem | null>(null);
  const terms = useTerms();
  const makes = namesByKind(terms).make;

  const set = (change: Partial<CarFormValues>) => setValues((current) => ({ ...current, ...change }));
  /** value and onChange for a plain text field */
  const bind = (key: keyof CarFormValues) => ({
    value: values[key],
    onChange: (event: { target: { value: string } }) => set({ [key]: event.target.value }),
  });
  /** the chips under a field: the choices, the one the field holds, and what a tap does */
  const choices = (key: "make" | "fuel" | "transmission" | "drivetrain", options: string[]) => ({
    options,
    selected: knownName(options, values[key]),
    onPick: (option: string) => set({ [key]: togglePick(values[key], option) }),
  });
  const makeChoices = choices("make", suggest(makes, values.make));

  function save(event: FormEvent) {
    event.preventDefault();
    const result = toCarDraft(values, format.language, makes);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    submit(async () => {
      await saveCar(car?.id, result.value);
      sheet.close();
    }).catch(() => setError(problem("carForm.errors.saveFailed")));
  }

  async function remove(existing: Car) {
    if (!confirm(t("carForm.confirmDelete", { name: carTitle(existing) }))) return;
    try {
      await deleteCar(existing.id);
    } catch {
      setError(problem("carForm.errors.deleteFailed"));
      return;
    }
    (props.onDeleted ?? props.onClose)();
  }

  return (
    <FormSheet
      sheet={sheet}
      title={car ? t("carForm.editTitle") : t("carForm.addTitle")}
      description={car ? t("carForm.editDescription") : t("carForm.addDescription")}
      editing={Boolean(car)}
      onSubmit={save}
      error={error ? problemText(t, error) : ""}
      submitLabel={car ? t("carForm.submitEdit") : t("carForm.submitAdd")}
      submitting={submitting}
      deleteLabel={t("carForm.delete")}
      onDelete={car ? () => void remove(car) : undefined}
    >
      <Field id="car-name" label={t("carForm.nickname")} description={t("carForm.nicknameHint")}>
        <Input id="car-name" {...bind("name")} placeholder={t("carForm.nicknamePlaceholder")} autoFocus={!car} />
      </Field>
      <div className="grid gap-1.5">
        <div className="grid grid-cols-2 gap-3">
          <Field id="car-make" label={t("carForm.make")}>
            <Input id="car-make" {...bind("make")} placeholder={t("carForm.makePlaceholder")} />
          </Field>
          <Field id="car-model" label={t("carForm.model")}>
            <Input id="car-model" {...bind("model")} placeholder={t("carForm.modelPlaceholder")} />
          </Field>
        </div>
        {/* makes typed for other cars, under both fields so the chips have room */}
        {makeChoices.options.length > 0 && <Suggestions {...makeChoices} />}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field id="car-year" label={t("carForm.year")}>
          <Input
            id="car-year"
            value={values.year}
            onChange={(e) => set({ year: cleanYear(e.target.value) })}
            inputMode="numeric"
            placeholder={t("carForm.yearPlaceholder")}
          />
        </Field>
        <Field id="car-color" label={t("carForm.color")}>
          <Input id="car-color" {...bind("color")} placeholder={t("carForm.colorPlaceholder")} />
        </Field>
      </div>

      <FormSection title={t("carForm.specsTitle")} description={t("carForm.specsDescription")} />
      <Field id="car-engine" label={t("carForm.engine")} description={t("carForm.engineHint")}>
        <Input id="car-engine" {...bind("engine")} placeholder={t("carForm.enginePlaceholder")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="car-displacement" label={t("carForm.displacement")}>
          <Input id="car-displacement" {...bind("displacement")} placeholder={t("carForm.displacementPlaceholder")} />
        </Field>
        <Field id="car-power" label={t("carForm.power")}>
          <Input id="car-power" {...bind("power")} placeholder={t("carForm.powerPlaceholder")} />
        </Field>
      </div>
      <Field id="car-fuel" label={t("carForm.fuel")}>
        <Input id="car-fuel" {...bind("fuel")} placeholder={t("carForm.fuelPlaceholder")} />
        <Suggestions {...choices("fuel", t("carForm.fuels", { returnObjects: true }))} />
      </Field>
      <Field id="car-transmission" label={t("carForm.transmission")}>
        <Input id="car-transmission" {...bind("transmission")} placeholder={t("carForm.transmissionPlaceholder")} />
        <Suggestions {...choices("transmission", t("carForm.transmissions", { returnObjects: true }))} />
      </Field>
      <Field id="car-drivetrain" label={t("carForm.drivetrain")} description={t("carForm.drivetrainHint")}>
        <Input id="car-drivetrain" {...bind("drivetrain")} placeholder={t("carForm.drivetrainPlaceholder")} />
        <Suggestions {...choices("drivetrain", t("carForm.drivetrains", { returnObjects: true }))} />
      </Field>

      <FormSection title={t("carForm.purchaseTitle")} description={t("carForm.purchaseDescription")} />
      <div className="grid grid-cols-2 gap-3">
        <Field id="car-purchase-date" label={t("carForm.purchaseDate")}>
          <DateInput id="car-purchase-date" {...bind("purchaseDate")} emptyText={t("common.addDate")} />
        </Field>
        <Field id="car-purchase-price" label={t("carForm.purchasePrice")}>
          <MoneyInput id="car-purchase-price" symbol={format.currencySymbol} {...bind("purchasePrice")} placeholder="0" />
        </Field>
      </div>

      <div className="border-t pt-4">
        <Field id="car-notes" label={t("carForm.notes")} description={t("carForm.notesHint")}>
          <Textarea id="car-notes" {...bind("notes")} rows={3} />
        </Field>
      </div>
    </FormSheet>
  );
}
