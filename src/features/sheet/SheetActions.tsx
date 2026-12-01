import { DownloadSimple, Table, UploadSimple } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { Mod } from "@/domain/mod";
import { useFormat } from "@/i18n/use-format";
import { alertFailure } from "@/lib/alert-failure";
import { saveTextFile } from "@/lib/save-file";
import { CSV_TYPE, csvFileName, modsText } from "./sheet-files";
import { sheetWords } from "./sheet-words";

/**
 * The way in and out of spreadsheets for a car's modifications: Import opens
 * the import sheet, Export hands over all of `mods` as a CSV file in the
 * layout Import reads.
 */
export function SheetActions(props: { carName: string; mods: Mod[]; onImport: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();

  function exportMods() {
    const text = modsText(props.mods, sheetWords(format.language));
    saveTextFile(csvFileName(t("sheet.fileName"), props.carName), text, CSV_TYPE).catch(alertFailure(t("sheet.exportFailed")));
  }

  // one slim line above the list: within reach however long the list gets
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h3 className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Table className="h-4 w-4" /> {t("sheet.sectionTitle")}
      </h3>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="h-8" onClick={props.onImport} aria-label={t("sheet.importFromSheet")}>
          <UploadSimple className="h-3.5 w-3.5" /> {t("sheet.import")}
        </Button>
        <Button variant="outline" size="sm" className="h-8" onClick={exportMods} aria-label={t("sheet.exportToSheet")}>
          <DownloadSimple className="h-3.5 w-3.5" /> {t("sheet.export")}
        </Button>
      </div>
    </div>
  );
}
