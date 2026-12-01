import { useRef, useState } from "react";
import { Archive, CaretDown, DownloadSimple, UploadSimple } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { exportTakeout, markTakeoutDone, useLastTakeout } from "@/data/takeout";
import { dayOf, today } from "@/domain/dates";
import { dayNumber } from "@/domain/mileage";
import type { ImportMode, ImportPreview } from "@/domain/takeout";
import { problem, problemText, type Problem } from "@/i18n/problem";
import { useFormat } from "@/i18n/use-format";
import { saveFile } from "@/lib/save-file";
import { ChangeSummary } from "./ChangeSummary";
import { ImportTakeoutSheet } from "./ImportTakeoutSheet";
import { packTakeout, readTakeoutFile, takeoutFileName, type TakeoutContents } from "./takeout-file";

/** What the card says under its buttons about the last thing it did. */
type Notice = { kind: "problem"; problem: Problem } | { kind: "exported" } | { kind: "imported"; mode: ImportMode; done: ImportPreview };

/**
 * Everything out in one file, and back in: the export button (share sheet on
 * a phone, download elsewhere), when the last export was, the import, and how
 * the two keep more than one device going.
 */
export function TakeoutCard() {
  const { t } = useTranslation();
  const format = useFormat();
  const last = useLastTakeout();
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"exporting" | "reading" | null>(null);
  // a file that was made but not handed over yet: the next tap hands over this one
  const [ready, setReady] = useState<File | null>(null);
  const [picked, setPicked] = useState<TakeoutContents | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  async function makeFile(): Promise<File> {
    const { document, files } = await exportTakeout();
    const name = t("takeout.readMe.name");
    const date = new Intl.DateTimeFormat(format.language, { dateStyle: "long" }).format(new Date(document.exportedAt));
    const zip = await packTakeout(document, files, { name, text: t("takeout.readMe.text", { name, date }) });
    return new File([zip], takeoutFileName(t("takeout.fileWord"), new Date(document.exportedAt)), { type: zip.type });
  }

  /**
   * A phone only opens the share sheet right after a tap, and making a big
   * file can outlast that; the person may also close the sheet. Either way the
   * file is kept, and the button becomes "Save the file".
   */
  async function handOver(file: File) {
    const saved = await saveFile(file).catch((cause: unknown) => {
      console.error(cause);
      return false;
    });
    if (!saved) {
      setReady(file);
      return;
    }
    setReady(null);
    setNotice({ kind: "exported" });
    // the file is out either way: failing to note when must not read as a failed export
    await markTakeoutDone().catch(console.error);
  }

  function exportAll() {
    setBusy("exporting");
    setNotice(null);
    (ready ? handOver(ready) : makeFile().then(handOver))
      .catch((cause: unknown) => {
        console.error(cause);
        setNotice({ kind: "problem", problem: problem("takeout.problems.exportFailed") });
      })
      .finally(() => setBusy(null));
  }

  function open(file: File) {
    setBusy("reading");
    setNotice(null);
    readTakeoutFile(file)
      .then((read) => (read.ok ? setPicked(read.value) : setNotice({ kind: "problem", problem: read.error })))
      .catch((cause: unknown) => {
        console.error(cause);
        setNotice({ kind: "problem", problem: problem("takeout.problems.unreadable") });
      })
      .finally(() => setBusy(null));
  }

  function imported(mode: ImportMode, done: ImportPreview) {
    // a file made before the import no longer says what is on this device
    setReady(null);
    setNotice({ kind: "imported", mode, done });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Archive className="h-5 w-5" /> {t("takeout.title")}
        </CardTitle>
        <CardDescription>{t("takeout.description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-3">
        <div className="grid gap-1.5">
          <Button disabled={busy !== null} aria-busy={busy === "exporting"} onClick={exportAll}>
            <DownloadSimple className="h-5 w-5" />
            {busy === "exporting" ? t("takeout.exporting") : ready ? t("takeout.save") : t("takeout.export")}
          </Button>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {ready ? t("takeout.ready") : <LastTakeout time={last} />}
          </p>
        </div>
        <Button variant="outline" disabled={busy !== null} aria-busy={busy === "reading"} onClick={() => picker.current?.click()}>
          <UploadSimple className="h-5 w-5" />
          {busy === "reading" ? t("takeout.reading") : t("takeout.import")}
        </Button>
        <input
          ref={picker}
          type="file"
          accept=".zip,application/zip"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const [file] = Array.from(event.target.files || []);
            event.target.value = ""; // so the same file can be chosen again
            if (file) open(file);
          }}
        />
        {/* there from the start, so a screen reader hears what appears in it; no gap while it is empty */}
        <div aria-live="polite" className="text-sm empty:hidden">
          {notice && <NoticeText notice={notice} />}
        </div>
        <DevicesHelp />
      </CardContent>
      {picked && <ImportTakeoutSheet takeout={picked} onDone={imported} onClose={() => setPicked(null)} />}
    </Card>
  );
}

/** "Last export: 12 days ago", "today", "never"; nothing until it is known. */
function LastTakeout({ time }: { time: number | null | undefined }) {
  const { t } = useTranslation();
  const format = useFormat();
  if (time === undefined) return null;
  if (time === null) return t("takeout.never");
  const days = dayNumber(today()) - dayNumber(dayOf(time));
  return t("takeout.last", { when: new Intl.RelativeTimeFormat(format.language, { numeric: "auto" }).format(-days, "day") });
}

function NoticeText({ notice }: { notice: Notice }) {
  const { t } = useTranslation();
  if (notice.kind === "problem") return <p className="font-medium">{problemText(t, notice.problem)}</p>;
  if (notice.kind === "exported") return <p className="text-muted-foreground">{t("takeout.exported")}</p>;
  return (
    <div className="grid gap-1.5 text-muted-foreground">
      <p className="font-medium text-foreground">{t(`takeout.done.${notice.mode}`)}</p>
      <ChangeSummary preview={notice.done} nothing={t("takeout.done.nothing")} />
    </div>
  );
}

/** The steps for keeping two devices going, folded away until asked for. */
function DevicesHelp() {
  const { t } = useTranslation();
  return (
    <details className="group rounded-md border">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-md px-3 text-sm font-medium touch-manipulation focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {t("takeout.help.title")}
        <CaretDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-2 px-3 pb-3 text-sm text-muted-foreground">
        <ol className="grid list-decimal gap-1.5 pl-5">
          {t("takeout.help.steps", { returnObjects: true }).map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p>{t("takeout.help.start")}</p>
        <p>{t("takeout.help.backup")}</p>
      </div>
    </details>
  );
}
