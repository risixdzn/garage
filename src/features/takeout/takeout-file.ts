// The takeout as one file: a zip with garage.json, the photos it names and a
// read-me for whoever opens it by hand.
import type { TakeoutFile } from "@/data/takeout";
import { dayOf } from "@/domain/dates";
import { parseTakeout, writeTakeout, type TakeoutDocument, type TakeoutProblem } from "@/domain/takeout";
import { problem, type Problem } from "@/i18n/problem";
import { fail, ok, type Result } from "@/lib/result";
import { unzipFiles, zipFiles } from "@/lib/zip";

/** The file the app reads back; everything else in the zip is found from it. */
const DOCUMENT_NAME = "garage.json";

/** The text file that explains the others, in the language the app was in. */
export interface ReadMe {
  name: string;
  text: string;
}

/** A takeout that was read: the document, and the files that came beside it, by the paths the document uses. */
export interface TakeoutContents {
  document: TakeoutDocument;
  files: Map<string, Blob>;
}

/**
 * "garagem-2026-11-28-1432.zip" for one made on that day at 14:32, by the
 * device's clock: in a folder, the names tell two takeouts apart and sort the
 * newest last.
 */
export function takeoutFileName(word: string, made: Date): string {
  const time = String(made.getHours()).padStart(2, "0") + String(made.getMinutes()).padStart(2, "0");
  return `${word}-${dayOf(made)}-${time}.zip`;
}

/** The zip: the read-me and garage.json first, where they are seen on opening it, then the photos. */
export function packTakeout(document: TakeoutDocument, files: readonly TakeoutFile[], readMe: ReadMe): Promise<Blob> {
  return zipFiles([
    { path: readMe.name, blob: new Blob([readMe.text], { type: "text/plain" }) },
    { path: DOCUMENT_NAME, blob: new Blob([writeTakeout(document)], { type: "application/json" }) },
    ...files,
  ]);
}

/** Opens a zip someone picked and reads the takeout in it, or says why it can't be used. */
export async function readTakeoutFile(file: Blob): Promise<Result<TakeoutContents, Problem>> {
  const unzipped = await unzipFiles(file);
  if (!unzipped.ok) return fail(problem(`takeout.problems.${unzipped.error}`));
  const files = besideDocument(unzipped.value);
  const json = files.get(DOCUMENT_NAME);
  if (!json) return fail(problem("takeout.problems.noDocument"));
  const parsed = parseTakeout(await json.text());
  if (!parsed.ok) return fail(parseProblem(parsed.error));
  return ok({ document: parsed.value, files });
}

/**
 * The files by their path from the folder garage.json is in. A takeout that
 * was unpacked and zipped again by hand usually has everything one folder
 * down ("garagem-2026-11-28/garage.json"), and the document's paths start
 * where it is. Without a garage.json the files are given back as they are.
 */
function besideDocument(files: ReadonlyMap<string, Blob>): Map<string, Blob> {
  const [nearest] = [...files.keys()]
    .filter((path) => path === DOCUMENT_NAME || path.endsWith("/" + DOCUMENT_NAME))
    .sort((a, b) => a.length - b.length);
  if (nearest === undefined) return new Map(files);
  const folder = nearest.slice(0, -DOCUMENT_NAME.length);
  return new Map([...files].filter(([path]) => path.startsWith(folder)).map(([path, blob]) => [path.slice(folder.length), blob]));
}

function parseProblem({ kind, where }: TakeoutProblem): Problem {
  if (kind === "damaged" && where) return problem("takeout.problems.damagedAt", { where });
  return problem(`takeout.problems.${kind}`);
}
