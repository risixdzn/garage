import { useTranslation } from "react-i18next";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useFormat } from "@/i18n/use-format";
import type { ModFormFieldProps } from "./mod-form";

/** The odometer when the part went on; shown once the modification is installed. */
export function InstallMileageField({ form, update }: ModFormFieldProps) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <Field
      id="mod-install-km"
      label={t("modForm.installKm", { unit: format.distanceUnit })}
      description={t("modForm.installKmHint")}
      className="max-w-[14rem]"
    >
      <Input
        id="mod-install-km"
        value={form.installKm}
        onChange={(e) => update((current) => ({ ...current, installKm: e.target.value }))}
        inputMode="numeric"
        placeholder="0"
      />
    </Field>
  );
}
