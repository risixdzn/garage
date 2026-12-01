import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormSection, FormSheet } from "@/components/FormSheet";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { NativeSelect } from "@/components/ui/native-select";
import { Segmented } from "@/components/ui/segmented";
import { useSheet } from "@/components/ui/use-sheet";
import { deleteCost, deleteRecurring, endRecurring, saveCost, saveRecurring } from "@/data/costs";
import { useReadingsToCheck } from "@/data/mileage";
import { carTitle, type Car } from "@/domain/car";
import type { Cost, CostType, Recurring } from "@/domain/costs";
import { today } from "@/domain/dates";
import { problem, problemText, type Problem } from "@/i18n/problem";
import { useFormat } from "@/i18n/use-format";
import { useSubmitOnce } from "@/lib/use-submit-once";
import { CostTypeField } from "./CostTypeField";
import { MonthsField } from "./MonthsField";
import {
  asksForFuel,
  asksForScope,
  fuelContext,
  initialCostForm,
  pricePerLiter,
  setDate,
  toCostDraft,
  toRecurringDraft,
  type CostFormState,
  type Repeat,
} from "./cost-form";
import { endedOn } from "./recurring-list";

/**
 * Adds a cost to a car, paid once or on a schedule; or edits a one-off payment
 * (`cost`) or a recurring cost (`recurring`). A new cost starts on `carId`, as
 * fuel paid once unless `type` says another kind or `repeat` that it comes back.
 */
export function CostForm(props: {
  cars: Car[];
  carId: number;
  type?: CostType;
  repeat?: Repeat;
  cost?: Cost;
  recurring?: Recurring;
  onClose: () => void;
}) {
  const { cost, recurring } = props;
  const editing = Boolean(cost || recurring);
  const { t } = useTranslation();
  const format = useFormat();
  const sheet = useSheet(props.onClose);
  const { submitting, submit } = useSubmitOnce();
  const [day] = useState(today);
  const [shownFuel] = useState(() => ({ liters: format.volumeToInput(cost?.liters), odometer: format.distanceToInput(cost?.km) }));
  const [form, setForm] = useState<CostFormState>(() =>
    initialCostForm({
      carId: props.carId,
      type: props.type,
      repeat: props.repeat,
      cost,
      recurring,
      today: day,
      locale: format.language,
      fuel: shownFuel,
    }),
  );
  // the odometer of a fill-up is checked against the readings of the car chosen in the form
  const readings = useReadingsToCheck(form.carId);
  const [error, setError] = useState<Problem | null>(null);
  const set = (change: Partial<CostFormState>) => setForm((current) => ({ ...current, ...change }));
  const isRecurring = form.repeat === "recurring";

  function save(event: FormEvent) {
    event.preventDefault();
    if (isRecurring) {
      const result = toRecurringDraft(form, format.language);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      submit(async () => {
        await saveRecurring(form.carId, recurring?.id, result.value, day, form.scope);
        sheet.close();
      }).catch(() => setError(problem("costs.errors.saveFailed")));
      return;
    }
    if (!readings) return; // still loading: the button is off until they are here
    const result = toCostDraft(form, format.language, fuelContext(cost, shownFuel, readings, day), format);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    submit(async () => {
      await saveCost(form.carId, cost?.id, result.value);
      sheet.close();
    }).catch(() => setError(problem("costs.errors.saveFailed")));
  }

  async function remove() {
    const confirmText = recurring ? t("costs.form.confirmDeleteRecurring") : t("costs.form.confirmDelete");
    if (!confirm(confirmText)) return;
    try {
      if (recurring) await deleteRecurring(recurring.id);
      else if (cost) await deleteCost(cost.id);
    } catch {
      setError(problem("costs.errors.deleteFailed"));
      return;
    }
    sheet.close();
  }

  function stop(existing: Recurring) {
    submit(async () => {
      await endRecurring(existing.id, day);
      sheet.close();
    }).catch(() => setError(problem("costs.errors.stopFailed")));
  }

  const ended = recurring && endedOn(recurring, day);
  const asksScope = asksForScope(recurring, day);
  const perLiter = pricePerLiter(form, format.language, format);

  function description() {
    if (!recurring) return cost ? t("costs.form.editDescription") : t("costs.form.addDescription");
    return asksScope ? t("costs.form.editRecurringScopeDescription") : t("costs.form.editRecurringDescription");
  }

  return (
    <FormSheet
      sheet={sheet}
      title={recurring ? t("costs.form.editRecurringTitle") : cost ? t("costs.form.editTitle") : t("costs.form.addTitle")}
      description={description()}
      editing={editing}
      onSubmit={save}
      error={error ? problemText(t, error) : ""}
      submitLabel={editing ? t("costs.form.submitEdit") : t("costs.form.submitAdd")}
      submitting={submitting || (!isRecurring && !readings)}
      deleteLabel={recurring ? t("costs.form.deleteRecurring") : t("costs.form.delete")}
      onDelete={editing ? () => void remove() : undefined}
    >
      {/* a recurring cost stays on its car: its payments already stored belong there */}
      {props.cars.length > 1 && !recurring && (
        <Field id="cost-car" label={t("costs.form.car")}>
          <NativeSelect id="cost-car" value={form.carId} onChange={(e) => set({ carId: Number(e.target.value) })}>
            {props.cars.map((car) => (
              <option key={car.id} value={car.id}>
                {carTitle(car)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      )}
      <CostTypeField value={form.type} onChange={(type) => set({ type })} />
      {!editing && (
        <Field label={t("costs.form.repeat")} description={isRecurring ? t("costs.form.recurringHint") : t("costs.form.onceHint")}>
          <Segmented
            label={t("costs.form.repeat")}
            value={form.repeat}
            options={[
              { value: "once", label: t("costs.form.once") },
              { value: "recurring", label: t("costs.form.recurring") },
            ]}
            onChange={(repeat) => set({ repeat })}
          />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field id="cost-amount" label={isRecurring ? t("costs.form.amountEach") : t("costs.form.amount")}>
          <MoneyInput
            id="cost-amount"
            symbol={format.currencySymbol}
            value={form.amount}
            onChange={(e) => set({ amount: e.target.value })}
            placeholder="0"
            autoFocus={!editing}
          />
        </Field>
        <Field id="cost-date" label={isRecurring ? t("costs.form.start") : t("costs.form.date")}>
          <DateInput
            id="cost-date"
            value={form.date}
            onChange={(e) => setForm((current) => setDate(current, e.target.value))}
            emptyText={t("common.addDate")}
          />
        </Field>
      </div>
      {asksForFuel(form) && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field id="cost-liters" label={t(`costs.form.volume.${format.volumeUnit}`)}>
              <Input
                id="cost-liters"
                value={form.liters}
                onChange={(e) => set({ liters: e.target.value })}
                inputMode="decimal"
                placeholder="0"
              />
            </Field>
            <Field id="cost-odometer" label={t("costs.form.odometer", { unit: format.distanceUnit })}>
              <Input
                id="cost-odometer"
                value={form.odometer}
                onChange={(e) => set({ odometer: e.target.value })}
                inputMode="numeric"
                placeholder="0"
              />
            </Field>
          </div>
          {/* under the fields, so typing the litres doesn't push them down */}
          {perLiter !== undefined && (
            <p className="-mt-2 text-xs font-medium tabular-nums">
              {t(`costs.form.pricePer.${format.volumeUnit}`, { price: format.moneyPerVolume(perLiter) })}
            </p>
          )}
          <p className="-mt-2 text-xs text-muted-foreground">{t("costs.form.fuelHint")}</p>
        </>
      )}
      {isRecurring && (
        <>
          <p className="-mt-2 text-xs text-muted-foreground">
            {t("costs.form.amountEachHint")} {t("costs.form.startHint")}
          </p>
          <MonthsField form={form} update={setForm} />
          <Field
            id="cost-end"
            label={t("costs.form.end")}
            description={ended ? t("costs.form.endedOn", { day: format.day(ended) }) : t("costs.form.endHint")}
          >
            <DateInput id="cost-end" value={form.end} onChange={(e) => set({ end: e.target.value })} emptyText={t("common.addDate")} />
          </Field>
        </>
      )}
      <Field id="cost-note" label={t("costs.form.note")}>
        <Input
          id="cost-note"
          value={form.note}
          onChange={(e) => set({ note: e.target.value })}
          placeholder={t("costs.form.notePlaceholder")}
        />
      </Field>
      {asksScope && (
        <Field label={t("costs.form.scope")} description={t("costs.form.scopeHint")}>
          <Segmented
            label={t("costs.form.scope")}
            value={form.scope}
            options={[
              { value: "fromToday", label: t("costs.form.scopeFromToday") },
              { value: "all", label: t("costs.form.scopeAll") },
            ]}
            onChange={(scope) => set({ scope })}
          />
        </Field>
      )}
      {/* one that hasn't started yet is deleted rather than stopped */}
      {recurring && !ended && recurring.start <= day && (
        <div className="grid gap-2">
          <FormSection title={t("costs.form.stopTitle")} description={t("costs.form.stopHint")} />
          <Button type="button" variant="outline" disabled={submitting} onClick={() => stop(recurring)}>
            {t("costs.form.stop")}
          </Button>
        </div>
      )}
    </FormSheet>
  );
}
