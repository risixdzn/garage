import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CheckCircle, DownloadSimple, FileCsv, Warning } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useSheet } from "@/components/ui/use-sheet";
import { addMods } from "@/data/mods";
import { dayAsTyped, dayOrderOf } from "@/domain/dates";
import { modTotal, type Mod, type ModDraft } from "@/domain/mod";
import { useModNames } from "@/features/mods/use-mod-names";
import { problem, problemText, type Problem } from "@/i18n/problem";
import { useFormat } from "@/i18n/use-format";
import { alertFailure } from "@/lib/alert-failure";
import { saveTextFile } from "@/lib/save-file";
import { decodeText, isPlainText, isWorkbook } from "@/lib/text-file";
import { useSubmitOnce } from "@/lib/use-submit-once";
import {
  choicesOf,
  groupProblems,
  lineRanges,
  planImport,
  readSheetText,
  writeSheet,
  type ImportPlan,
  type SheetProblem,
  type SheetReading,
  type SheetWords,
} from "./mod-sheet";
import { CSV_TYPE, csvFileName, templateText } from "./sheet-files";
import { sheetWords } from "./sheet-words";

/** How many items of a list the preview shows before it offers the rest. */
const SHOWN = 30;

/** A sheet that was read, and what importing it into the car will do. */
interface Checked {
  reading: SheetReading;
  plan: ImportPlan;
}

/**
 * Imports modifications into a car from a spreadsheet: a CSV file, or cells
 * pasted in. First where the sheet comes from, with how to lay it out; then
 * what was understood, row by row, before anything is saved. `mods` are the car's.
 */
export function ImportSheet(props: { carId: number; carName: string; mods: Mod[]; onClose: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const sheet = useSheet(props.onClose);
  const { submitting, submit } = useSubmitOnce();
  const names = useModNames();
  const words = sheetWords(format.language);
  const [text, setText] = useState("");
  const [error, setError] = useState<Problem | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  const content = useRef<HTMLDivElement>(null);

  /** Moves between the two steps; each starts at its top, wherever the other was scrolled to. */
  function show(step: Checked | null) {
    setError(null);
    setChecked(step);
    content.current?.scrollTo({ top: 0 });
  }

  function check(source: string) {
    const reading = readSheetText(source, words, names);
    if (!reading.ok) {
      setError(reading.error);
      return;
    }
    show({ reading: reading.value, plan: planImport(reading.value.rows, props.mods) });
  }

  function checkPasted() {
    if (text.trim()) check(text);
    else setError(problem("sheet.nothingPasted"));
  }

  async function readFile(file: File) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (isWorkbook(bytes)) {
        setError(problem("sheet.fileIsWorkbook"));
        return;
      }
      const decoded = decodeText(bytes);
      if (!isPlainText(decoded)) {
        setError(problem("sheet.fileUnreadable"));
        return;
      }
      setText(decoded);
      check(decoded);
    } catch (cause) {
      console.error(cause);
      setError(problem("sheet.fileUnreadable"));
    }
  }

  function importAll(plan: ImportPlan) {
    submit(async () => {
      await addMods(props.carId, plan.mods);
      sheet.close();
    }).catch(() => setError(problem("sheet.importFailed")));
  }

  return (
    <Sheet open={sheet.open} onOpenChange={(open) => !open && sheet.close()}>
      {/* no keyboard popping up over the sheet as it opens */}
      <SheetContent ref={content} closeLabel={t("common.close")} onOpenAutoFocus={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>{checked ? t("sheet.previewTitle") : t("sheet.importTitle")}</SheetTitle>
          <SheetDescription>
            {checked ? t("sheet.previewDescription") : t("sheet.importDescription", { car: props.carName })}
          </SheetDescription>
        </SheetHeader>
        {checked ? (
          <Preview
            checked={checked}
            error={error}
            importing={submitting}
            onImport={() => importAll(checked.plan)}
            onBack={() => show(null)}
          />
        ) : (
          <Source words={words} text={text} onText={setText} error={error} onFile={readFile} onCheck={checkPasted} />
        )}
      </SheetContent>
    </Sheet>
  );
}

/** The first step: a file or pasted text to check, then how to lay the spreadsheet out and the template. */
function Source(props: {
  words: SheetWords;
  text: string;
  onText: (text: string) => void;
  error: Problem | null;
  onFile: (file: File) => Promise<void>;
  onCheck: () => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const problemLine = useRef<HTMLParagraphElement>(null);
  // what went wrong with a file is said further down than the button that chose it: bring it into view
  useEffect(() => {
    if (props.error) problemLine.current?.scrollIntoView({ block: "center" });
  }, [props.error]);

  function submit(event: FormEvent) {
    event.preventDefault();
    props.onCheck();
  }

  return (
    <form onSubmit={submit} className="mt-5 grid grid-cols-1 gap-5">
      <div className="grid gap-1.5">
        <Button type="button" variant="outline" className="w-full" onClick={() => input.current?.click()}>
          <FileCsv className="h-5 w-5" /> {t("sheet.chooseFile")}
        </Button>
        <input
          ref={input}
          id="sheet-file"
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const [file] = Array.from(event.target.files || []);
            event.target.value = ""; // so the same file can be chosen again after fixing it
            if (file) void props.onFile(file);
          }}
        />
        <p className="text-xs text-muted-foreground">{t("sheet.fileHint")}</p>
      </div>

      <Field id="sheet-text" label={t("sheet.pasteLabel")} description={t("sheet.pasteHint")}>
        <Textarea
          id="sheet-text"
          value={props.text}
          onChange={(event) => props.onText(event.target.value)}
          placeholder={t("sheet.pastePlaceholder")}
          rows={5}
          wrap="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="font-mono text-sm"
        />
      </Field>

      {props.error && (
        <p ref={problemLine} className="text-sm font-medium">
          {problemText(t, props.error)}
        </p>
      )}
      <SheetFooter>
        <Button type="submit" size="lg">
          {t("sheet.check")}
        </Button>
      </SheetFooter>
      <LayoutHelp words={props.words} />
    </form>
  );
}

/** How to lay out a spreadsheet the import reads, with the template to start from. */
function LayoutHelp({ words }: { words: SheetWords }) {
  const { t } = useTranslation();
  const format = useFormat();
  // the titles of a sheet with nothing in it: every column, the numbered ones once
  const [columns] = writeSheet([], [], words);
  const alsoCalled = [
    ...t("sheet.alsoCalled.name", { returnObjects: true }).slice(0, 2),
    ...t("sheet.alsoCalled.expenseAmount", { returnObjects: true }).slice(0, 2),
    ...t("sheet.alsoCalled.status", { returnObjects: true }).slice(0, 1),
    ...t("sheet.alsoCalled.notes", { returnObjects: true }).slice(0, 1),
  ];

  function downloadTemplate() {
    saveTextFile(csvFileName(t("sheet.templateName")), templateText(t, words), CSV_TYPE).catch(alertFailure(t("sheet.templateFailed")));
  }

  return (
    <section className="grid gap-2 rounded-md border p-3">
      <h3 className="text-sm font-medium">{t("sheet.layoutTitle")}</h3>
      <ul className="grid list-disc gap-1 pl-4 text-xs text-muted-foreground">
        <li>{t("sheet.layout.titles", { column: words.columns.name[0] })}</li>
        <li>{t("sheet.layout.alsoCalled", { titles: alsoCalled.join(", ") })}</li>
        <li>
          {t("sheet.layout.values", {
            date: dayAsTyped("2026-03-15", dayOrderOf(format.language)),
            amount: (1250.5).toLocaleString(format.language, { useGrouping: false, minimumFractionDigits: 2 }),
            symbol: format.currencySymbol,
          })}
        </li>
        <li>{t("sheet.layout.words", { steps: choicesOf(words.statuses), priorities: choicesOf(words.priorities) })}</li>
        <li>{t("sheet.layout.more", { needs: words.columns.needs[0] })}</li>
      </ul>
      <ul className="flex min-w-0 flex-wrap gap-1" aria-label={t("sheet.layoutTitle")}>
        {columns.map((column) => (
          <li key={column} className="max-w-full truncate rounded border bg-muted px-1.5 py-0.5 text-xs">
            {column}
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" size="sm" className="mt-1 justify-self-start" onClick={downloadTemplate}>
        <DownloadSimple className="h-4 w-4" /> {t("sheet.template")}
      </Button>
      <p className="text-xs text-muted-foreground">{t("sheet.templateHint")}</p>
    </section>
  );
}

/** The second step: what will be imported and what is left out and why, then the button that saves it. */
function Preview(props: { checked: Checked; error: Problem | null; importing: boolean; onImport: () => void; onBack: () => void }) {
  const { t } = useTranslation();
  const { reading, plan } = props.checked;
  const ready = plan.mods.map((added) => added.draft);
  return (
    <div className="mt-5 grid grid-cols-1 gap-5">
      <section className="grid gap-2">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <CheckCircle className="h-5 w-5 shrink-0" weight="fill" /> {t("sheet.ready", { count: ready.length })}
        </h3>
        {ready.length > 0 && <Listing items={ready}>{(draft) => <ReadyLine draft={draft} />}</Listing>}
      </section>

      {reading.problems.length > 0 && (
        <LeftOut
          title={t("sheet.problemRows", { count: reading.problems.length })}
          hint={t("sheet.problemRowsHint")}
          problems={reading.problems}
        />
      )}
      {plan.dropped.length > 0 && <LeftOut title={t("sheet.droppedNeeds", { count: plan.dropped.length })} problems={plan.dropped} />}
      {plan.existing.length > 0 && (
        <section className="grid gap-1 text-sm">
          <h3 className="font-medium">{t("sheet.existing", { count: plan.existing.length })}</h3>
          <p className="break-words text-xs text-muted-foreground">
            {plan.existing
              .slice(0, SHOWN)
              .map((row) => row.draft.name)
              .join(", ")}
            {plan.existing.length > SHOWN && "…"}
          </p>
        </section>
      )}
      {reading.ignored.length > 0 && <Notice>{t("sheet.ignoredColumns", { columns: reading.ignored.join(", ") })}</Notice>}
      {reading.untitled.length > 0 && <Notice>{t("sheet.untitledColumns", { columns: reading.untitled.join(", ") })}</Notice>}

      {props.error && <p className="text-sm font-medium">{problemText(t, props.error)}</p>}
      <SheetFooter>
        <Button size="lg" disabled={ready.length === 0 || props.importing} onClick={props.onImport}>
          {props.importing ? t("sheet.importing") : t("sheet.importCount", { count: ready.length })}
        </Button>
        <Button variant="outline" size="lg" onClick={props.onBack}>
          {t("sheet.back")}
        </Button>
      </SheetFooter>
    </div>
  );
}

/** A modification about to be imported: its name, where it stands and since when, who makes it, and what it costs. */
function ReadyLine({ draft }: { draft: ModDraft }) {
  const { t } = useTranslation();
  const format = useFormat();
  const day = draft.dates[draft.status];
  const step = t(`status.${draft.status}.label`) + (day ? " " + format.day(day) : "");
  return (
    <div className="px-3 py-2">
      <p className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-medium">{draft.name}</span>
        {draft.expenses.length > 0 && <span className="shrink-0 tabular-nums">{format.money(modTotal(draft))}</span>}
      </p>
      <p className="break-words text-xs text-muted-foreground">{[step, draft.brand, draft.category].filter(Boolean).join(" · ")}</p>
    </div>
  );
}

/** Rows or needs that are left out: each reason once, with the rows it is about. */
function LeftOut(props: { title: string; hint?: string; problems: SheetProblem[] }) {
  const { t } = useTranslation();
  return (
    <section className="grid gap-2">
      <h3 className="flex items-center gap-2 text-sm font-medium">
        <Warning className="h-5 w-5 shrink-0" /> {props.title}
      </h3>
      <Listing items={groupProblems(props.problems)}>
        {({ lines, problem: why }) => (
          <p className="break-words px-3 py-2">
            <span className="font-medium">{t("sheet.rows", { count: lines.length, lines: lineRanges(lines) })}</span>
            <span className="text-muted-foreground"> · {problemText(t, why)}</span>
          </p>
        )}
      </Listing>
      {props.hint && <p className="text-xs text-muted-foreground">{props.hint}</p>}
    </section>
  );
}

/** Something left out of the import that is not a row: said with the same weight as the rows that are. */
function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 break-words text-sm font-medium">
      <Warning className="h-5 w-5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** A list that shows its first items and a button for the rest, so a long sheet doesn't bury what comes after it. */
function Listing<T>(props: { items: readonly T[]; children: (item: T) => ReactNode }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const shown = all ? props.items : props.items.slice(0, SHOWN);
  const hidden = props.items.length - shown.length;
  return (
    <ul className="min-w-0 divide-y rounded-md border text-sm">
      {shown.map((item, i) => (
        // shown only, in the order of the sheet, never reordered
        <li key={i}>{props.children(item)}</li>
      ))}
      {hidden > 0 && (
        <li>
          <button
            type="button"
            className="w-full px-3 py-2.5 text-left text-xs font-medium underline underline-offset-4"
            onClick={() => setAll(true)}
          >
            {t("sheet.showAll", { count: hidden })}
          </button>
        </li>
      )}
    </ul>
  );
}
