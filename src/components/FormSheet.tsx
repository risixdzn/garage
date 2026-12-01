import type { FormEvent, ReactNode } from "react";
import { Trash } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * A form in a sheet that slides up from the bottom: title, one line on what it
 * is for, the fields, an error line, Save and an optional Delete.
 */
export function FormSheet(props: {
  sheet: { open: boolean; close: () => void };
  title: string;
  description: string;
  /** When editing, don't jump into the first field and pop the keyboard. */
  editing: boolean;
  onSubmit: (event: FormEvent) => void;
  error: string;
  submitLabel: string;
  submitting: boolean;
  deleteLabel?: string;
  onDelete?: () => void;
  /** More room between the groups of a long form. */
  roomy?: boolean;
  children: ReactNode;
}) {
  const { sheet } = props;
  const { t } = useTranslation();
  return (
    <Sheet open={sheet.open} onOpenChange={(open) => !open && sheet.close()}>
      <SheetContent closeLabel={t("common.close")} onOpenAutoFocus={(event) => props.editing && event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>{props.title}</SheetTitle>
          <SheetDescription>{props.description}</SheetDescription>
        </SheetHeader>
        <form onSubmit={props.onSubmit} className={cn("mt-5 grid grid-cols-1", props.roomy ? "gap-5" : "gap-4")}>
          {props.children}
          {props.error && <p className="text-sm font-medium text-foreground">{props.error}</p>}
          <SheetFooter>
            <Button type="submit" size="lg" disabled={props.submitting}>
              {props.submitLabel}
            </Button>
            {props.onDelete && (
              <Button type="button" variant="outline" size="lg" onClick={props.onDelete}>
                <Trash className="h-4 w-4" /> {props.deleteLabel}
              </Button>
            )}
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

/** A heading that starts a new group of fields. */
export function FormSection(props: { title: string; description?: string }) {
  return (
    <div className="border-t pt-4">
      <h3 className="font-display text-base font-semibold">{props.title}</h3>
      {props.description && <p className="text-xs text-muted-foreground">{props.description}</p>}
    </div>
  );
}
