import { X } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { canNeed, needsOf } from "@/domain/dependencies";
import type { Mod } from "@/domain/mod";
import { addNeed, removeNeed, type ModFormFieldProps } from "./mod-form";
import { STATUS_ICONS } from "./status-info";

/**
 * The other modifications this one needs: the ones picked so far, and a picker
 * to add one. `mod` is the modification being edited, if any; `mods` are the car's.
 */
export function NeedsField({ form, update, mod, mods }: ModFormFieldProps & { mod?: Mod; mods: Mod[] }) {
  const { t } = useTranslation();
  const picked = needsOf(form, mods);
  const toPick = canNeed(mod, mods).filter((other) => !form.dependsOn.includes(other.id));
  return (
    <div className="grid gap-1.5">
      <Label>{t("modForm.needs")}</Label>
      <p className="text-xs text-muted-foreground">{t("modForm.needsHint")}</p>
      {picked.length > 0 && (
        // min-w-0: a long name is cut short instead of making the whole form wider
        <ul className="mt-1 min-w-0 divide-y rounded-md border">
          {picked.map((need) => {
            const Icon = STATUS_ICONS[need.status];
            return (
              <li key={need.id} className="flex items-center gap-2.5 py-1 pl-3 pr-1">
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{need.name}</span>
                  <span className="block text-xs text-muted-foreground">{t(`status.${need.status}.label`)}</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="w-9 shrink-0"
                  aria-label={t("modForm.removeNeed", { name: need.name })}
                  onClick={() => update((current) => removeNeed(current, need.id))}
                >
                  <X className="h-4 w-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {toPick.length > 0 && (
        // always back on its first line: picking adds to the list above
        <NativeSelect
          id="mod-needs"
          aria-label={t("modForm.needsAdd")}
          value=""
          onChange={(e) => update((current) => addNeed(current, Number(e.target.value)))}
          className="mt-1 text-muted-foreground"
        >
          <option value="" disabled>
            {t("modForm.needsAdd")}
          </option>
          {toPick.map((other) => (
            <option key={other.id} value={other.id}>
              {other.name}
            </option>
          ))}
        </NativeSelect>
      )}
      {picked.length === 0 && toPick.length === 0 && (
        <p className="mt-1 rounded-md border border-dashed px-3 py-2.5 text-xs text-muted-foreground">{t("modForm.needsNone")}</p>
      )}
    </div>
  );
}
