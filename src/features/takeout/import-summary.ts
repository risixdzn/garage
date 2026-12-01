// What bringing a takeout in changes, arranged for saying it in a few lines.
import { TAKEOUT_KINDS, type ChangeCount, type ImportPreview, type TakeoutKind } from "@/domain/takeout";

/** What happens to records, in the order it is said: the harmless first, what is deleted last. */
const RECORD_CHANGES = ["added", "updated", "removed"] as const;
type RecordChange = (typeof RECORD_CHANGES)[number];

/** What a line is about: one of the things that happen to records, or "also" for what changes beside them. */
export type Change = RecordChange | "also";

/** What a line counts: the kinds of record, and beside them the settings and the names on the saved lists. */
export type Counted = TakeoutKind | "settings" | "savedNames";

/** One line of the summary: everything one thing happens to, as "3 modifications, 2 photos". */
export interface SummaryLine {
  change: Change;
  counts: { kind: Counted; count: number }[];
}

/**
 * The lines that say what an import changes: one for what is new, one for what
 * is updated, one for what is deleted, each naming only the kinds it touches
 * (cars first, photos last), and one for the settings and saved names that
 * change too. A line with nothing to name is left out, so an import that
 * changes nothing has none.
 */
export function summaryLines(preview: ImportPreview): SummaryLine[] {
  const also: SummaryLine["counts"] = [
    { kind: "settings", count: preview.also.settings },
    { kind: "savedNames", count: preview.also.savedNames },
  ];
  const lines: SummaryLine[] = [
    ...RECORD_CHANGES.map((change) => ({ change, counts: countsOf(preview.changes, change) })),
    { change: "also", counts: also.filter(({ count }) => count > 0) },
  ];
  return lines.filter((line) => line.counts.length > 0);
}

function countsOf(changes: Record<TakeoutKind, ChangeCount>, change: RecordChange): SummaryLine["counts"] {
  return TAKEOUT_KINDS.map((kind) => ({ kind, count: changes[kind][change] })).filter(({ count }) => count > 0);
}

/** Whether the import deletes anything from this device: what the person should see before agreeing. */
export function deletesSomething(lines: readonly SummaryLine[]): boolean {
  return lines.some((line) => line.change === "removed");
}
