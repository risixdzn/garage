import { Plus, X } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Suggestions } from "@/components/ui/suggestions";
import { suggest } from "@/domain/terms";
import { addLink, addLinkLabel, canRemoveLink, removeLink, updateLink, type ModFormFieldProps } from "./mod-form";

/** Shop pages, threads, videos: an address and an optional label per row, with the first few of `labels` to tap. */
export function LinksField({ form, update, labels }: ModFormFieldProps & { labels: readonly string[] }) {
  const { t } = useTranslation();
  const canRemove = canRemoveLink(form);
  const offered = suggest(labels, "");
  return (
    <div className="grid gap-1.5">
      <Label>{t("modForm.links")}</Label>
      <p className="text-xs text-muted-foreground">{t("modForm.linksHint")}</p>
      <div className="mt-1 grid gap-2">
        {form.links.map((row, i) => (
          <div className="flex items-start gap-1.5" key={row.key}>
            <div className="grid min-w-0 flex-1 gap-1.5">
              <Input
                value={row.url}
                onChange={(e) => update((current) => updateLink(current, row.key, { url: e.target.value }))}
                placeholder={t("modForm.linkPlaceholder")}
                inputMode="url"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                aria-label={t("modForm.link", { n: String(i + 1) })}
              />
              <Input
                value={row.label}
                onChange={(e) => update((current) => updateLink(current, row.key, { label: e.target.value }))}
                placeholder={t("modForm.linkLabelPlaceholder")}
                aria-label={t("modForm.linkLabel", { n: String(i + 1) })}
              />
            </div>
            {canRemove && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="w-9 shrink-0"
                aria-label={t("modForm.removeLink", { n: String(i + 1) })}
                onClick={() => update((current) => removeLink(current, row.key))}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
      </div>
      {offered.length > 0 && (
        <Suggestions options={offered} onPick={(label) => update((current) => addLinkLabel(current, label))} className="mt-1" />
      )}
      <Button type="button" variant="outline" size="sm" className="mt-1 justify-self-start" onClick={() => update(addLink)}>
        <Plus className="h-3.5 w-3.5" /> {t("modForm.addLink")}
      </Button>
    </div>
  );
}
