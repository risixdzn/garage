import { useEffect, useMemo, useState } from "react";
import { Warning } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useSheet } from "@/components/ui/use-sheet";
import { importTakeout, previewImport } from "@/data/takeout";
import type { ImportMode, ImportPreview } from "@/domain/takeout";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { useSubmitOnce } from "@/lib/use-submit-once";
import { ChangeSummary } from "./ChangeSummary";
import { deletesSomething, summaryLines } from "./import-summary";
import type { TakeoutContents } from "./takeout-file";

/** Merging first: it is what moving between devices needs, and it loses nothing. */
const MODES: readonly ImportMode[] = ["merge", "replace"];

/** What the chosen way of importing would change: not known yet, known, or it could not be worked out. */
type Comparison = "checking" | "failed" | ImportPreview;

/**
 * Brings a takeout that was read into this device: when the file was made, the
 * choice between merging and replacing, what the chosen one changes here, and
 * the button that does it. Replacing asks once more, in place.
 */
export function ImportTakeoutSheet(props: {
  takeout: TakeoutContents;
  onDone: (mode: ImportMode, done: ImportPreview) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const sheet = useSheet(props.onClose);
  const { submitting, submit } = useSubmitOnce();
  const { document, files } = props.takeout;
  const [mode, setMode] = useState<ImportMode>("merge");
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const comparison = useComparison(props.takeout, mode);
  const exported = new Intl.DateTimeFormat(format.language, { dateStyle: "long", timeStyle: "short" }).format(
    new Date(document.exportedAt),
  );

  function choose(chosen: ImportMode) {
    setMode(chosen);
    setAsking(false);
    setFailed(false);
  }

  function apply() {
    setFailed(false);
    submit(async () => {
      const done = await importTakeout(document, files, mode);
      props.onDone(mode, done);
      sheet.close();
    }).catch((cause: unknown) => {
      console.error(cause);
      setAsking(false);
      setFailed(true);
    });
  }

  return (
    <Sheet open={sheet.open} onOpenChange={(open) => !open && !submitting && sheet.close()}>
      <SheetContent closeLabel={t("common.close")} onOpenAutoFocus={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>{t("takeout.importSheet.title")}</SheetTitle>
          <SheetDescription>{t("takeout.importSheet.madeOn", { date: exported })}</SheetDescription>
        </SheetHeader>
        <div className="mt-5 grid grid-cols-1 gap-5">
          <fieldset className="grid gap-2" disabled={submitting}>
            <legend className="mb-2 text-sm font-medium">{t("takeout.importSheet.mode")}</legend>
            {MODES.map((each) => (
              <label
                key={each}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-md border p-3 touch-manipulation",
                  each === mode && "border-primary",
                )}
              >
                <input
                  type="radio"
                  name="takeout-mode"
                  checked={each === mode}
                  onChange={() => choose(each)}
                  aria-describedby={`takeout-mode-${each}`}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
                />
                <span className="grid min-w-0 gap-0.5">
                  <span className="text-sm font-medium">{t(`takeout.importSheet.${each}.label`)}</span>
                  <span id={`takeout-mode-${each}`} className="text-xs text-muted-foreground">
                    {t(`takeout.importSheet.${each}.hint`)}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>

          <section className="grid gap-2" aria-live="polite" aria-busy={comparison === "checking"}>
            <h3 className="text-sm font-medium">{t("takeout.importSheet.changes")}</h3>
            <Changes mode={mode} comparison={comparison} />
          </section>

          {failed && (
            <p role="alert" className="text-sm font-medium">
              {t("takeout.problems.importFailed")}
            </p>
          )}
          {asking ? (
            <div role="group" aria-labelledby="takeout-replace-ask" className="grid gap-3 rounded-md border border-primary p-3">
              <div className="flex items-start gap-2">
                <Warning className="mt-0.5 h-5 w-5 shrink-0" weight="fill" />
                <div className="grid gap-1">
                  <p id="takeout-replace-ask" className="text-sm font-medium">
                    {t("takeout.importSheet.replace.ask")}
                  </p>
                  <p className="text-xs text-muted-foreground">{t("takeout.importSheet.replace.askHint")}</p>
                </div>
              </div>
              <SheetFooter>
                <Button variant="destructive" size="lg" disabled={submitting} aria-busy={submitting} onClick={apply}>
                  {submitting ? t("takeout.importSheet.replace.busy") : t("takeout.importSheet.replace.yes")}
                </Button>
                {/* the safe answer is the one under the thumb and the keyboard */}
                <Button variant="outline" size="lg" autoFocus disabled={submitting} onClick={() => setAsking(false)}>
                  {t("takeout.importSheet.replace.no")}
                </Button>
              </SheetFooter>
            </div>
          ) : (
            <SheetFooter>
              {mode === "merge" ? (
                <Button size="lg" disabled={typeof comparison === "string" || submitting} aria-busy={submitting} onClick={apply}>
                  {submitting ? t("takeout.importSheet.merge.busy") : t("takeout.importSheet.merge.label")}
                </Button>
              ) : (
                <Button variant="destructive" size="lg" disabled={typeof comparison === "string"} onClick={() => setAsking(true)}>
                  <Warning className="h-5 w-5" /> {t("takeout.importSheet.replace.label")}
                </Button>
              )}
              <Button variant="outline" size="lg" disabled={submitting} onClick={sheet.close}>
                {t("takeout.importSheet.cancel")}
              </Button>
            </SheetFooter>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * What importing `takeout` in `mode` would change on this device, worked out
 * again whenever the mode changes. An answer for the other mode is never shown
 * under this one.
 */
function useComparison(takeout: TakeoutContents, mode: ImportMode): Comparison {
  const paths = useMemo(() => new Set(takeout.files.keys()), [takeout]);
  const [answer, setAnswer] = useState<{ mode: ImportMode; comparison: Comparison } | null>(null);
  useEffect(() => {
    let wanted = true;
    previewImport(takeout.document, paths, mode)
      .then((preview) => wanted && setAnswer({ mode, comparison: preview }))
      .catch((cause: unknown) => {
        console.error(cause);
        if (wanted) setAnswer({ mode, comparison: "failed" });
      });
    return () => {
      wanted = false;
    };
  }, [takeout, paths, mode]);
  return answer?.mode === mode ? answer.comparison : "checking";
}

/** The summary under "What changes on this device". */
function Changes({ mode, comparison }: { mode: ImportMode; comparison: Comparison }) {
  const { t } = useTranslation();
  if (comparison === "checking") return <p className="text-sm text-muted-foreground">{t("takeout.importSheet.checking")}</p>;
  if (comparison === "failed") return <p className="text-sm font-medium">{t("takeout.problems.previewFailed")}</p>;
  const lines = summaryLines(comparison);
  return (
    <div className="grid gap-1.5 text-sm text-muted-foreground">
      <ChangeSummary preview={comparison} nothing={t(`takeout.summary.nothing.${mode}`)} />
      {lines.length > 0 && !deletesSomething(lines) && <p>{t("takeout.summary.nothingRemoved")}</p>}
    </div>
  );
}
