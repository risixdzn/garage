import { unzip, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { fail, ok, type Result } from "./result";

/** A file inside an archive: where it sits ("photos/golf/wheels.jpg") and what it holds. */
export interface ZipEntry {
  path: string;
  blob: Blob;
}

/** Why an archive was not opened: it is not a zip file, or it unpacks to more than a phone can hold in memory. */
export type ZipProblem = "notZip" | "tooBig";

/** Past this an archive is not opened (nor read into memory to look): the page would run out of memory first. */
const MAX_ZIP_BYTES = 1024 ** 3;

const ZIP_TYPE = "application/zip";

/**
 * Packs files into one zip archive. Images go in as they are (a JPEG does not
 * shrink, and trying costs seconds on a phone); everything else is compressed.
 * One file is read and packed at a time, so the page keeps answering in
 * between and only one of them is in memory beside the archive.
 */
export async function zipFiles(entries: readonly ZipEntry[]): Promise<Blob> {
  const chunks: Uint8Array[] = [];
  let failure: Error | null = null;
  const zip = new Zip((error, chunk) => {
    if (error) failure = error;
    else chunks.push(chunk);
  });
  for (const { path, blob } of entries) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const file = blob.type.startsWith("image/") ? new ZipPassThrough(path) : new ZipDeflate(path);
    zip.add(file);
    file.push(bytes, true);
  }
  zip.end();
  if (failure) throw failure;
  return new Blob(chunks.map(blobPart), { type: ZIP_TYPE });
}

/**
 * Bytes as a Blob takes them, without copying. fflate's typings leave room for
 * memory shared between threads, which a Blob refuses and fflate never hands out.
 */
function blobPart(bytes: Uint8Array): BlobPart {
  const { buffer } = bytes;
  return buffer instanceof ArrayBuffer ? new Uint8Array(buffer, bytes.byteOffset, bytes.byteLength) : bytes.slice();
}

/**
 * Opens a zip archive: every file in it by its path (folders themselves are
 * not files). Anything that is not a zip, or is one cut short, is "notZip";
 * one that is, or unpacks to, more than `limit` bytes is "tooBig".
 */
export async function unzipFiles(archive: Blob, limit = MAX_ZIP_BYTES): Promise<Result<Map<string, Blob>, ZipProblem>> {
  if (archive.size > limit) return fail("tooBig");
  const bytes = new Uint8Array(await archive.arrayBuffer());
  // what the archive says it unpacks to, added up before anything is unpacked
  let unpacked = 0;
  const unzipped = await new Promise<Record<string, Uint8Array> | null>((resolve) => {
    unzip(
      bytes,
      {
        filter: (file) => {
          unpacked += file.originalSize;
          return unpacked <= limit && !file.name.endsWith("/");
        },
      },
      (error, files) => resolve(error ? null : files),
    );
  });
  if (!unzipped) return fail("notZip");
  if (unpacked > limit) return fail("tooBig");
  return ok(new Map(Object.entries(unzipped).map(([path, content]) => [path, new Blob([blobPart(content)])])));
}
