import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { TAKEOUT_FORMAT, writeTakeout, type TakeoutDocument } from "@/domain/takeout";
import { unzipFiles } from "@/lib/zip";
import { packTakeout, readTakeoutFile, takeoutFileName } from "./takeout-file";

const DOCUMENT: TakeoutDocument = {
  app: "Garage",
  format: TAKEOUT_FORMAT,
  exportedAt: "2026-11-28T14:32:00.000Z",
  cars: [],
  savedLists: { brand: [{ name: "Öhlins", usedAt: "2026-11-01T10:00:00.000Z" }], category: [], expenseLabel: [], linkLabel: [], make: [] },
  settings: [],
  deleted: [],
};
const READ_ME = { name: "LEIA-ME.txt", text: "O que é cada arquivo." };
const PHOTO = new Blob([Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3)], { type: "image/jpeg" });
const FILES = [
  { path: "photos/golf/rodas-1.jpg", blob: PHOTO },
  { path: "thumbnails/golf/rodas-1.jpg", blob: PHOTO },
];

const encode = (text: string) => new TextEncoder().encode(text);

/** A zip made by another program, as a file someone picks. */
function zipOf(files: Record<string, Uint8Array>): Blob {
  return new Blob([zipSync(files).slice()]);
}

async function problemOf(file: Blob) {
  const read = await readTakeoutFile(file);
  if (read.ok) throw new Error("the file was read");
  return read.error;
}

describe("the takeout file", () => {
  it("is named after the day and the time it was made, by the device's clock", () => {
    expect(takeoutFileName("garagem", new Date(2026, 10, 28, 14, 32))).toBe("garagem-2026-11-28-1432.zip");
    expect(takeoutFileName("garage", new Date(2026, 0, 5, 9, 5, 59))).toBe("garage-2026-01-05-0905.zip");
  });

  it("holds the read-me, garage.json as text a person can read, and the photos where the document says", async () => {
    const zip = await packTakeout(DOCUMENT, FILES, READ_ME);
    const unzipped = await unzipFiles(zip);
    if (!unzipped.ok) throw new Error(unzipped.error);
    expect([...unzipped.value.keys()]).toEqual(["LEIA-ME.txt", "garage.json", "photos/golf/rodas-1.jpg", "thumbnails/golf/rodas-1.jpg"]);
    expect(await unzipped.value.get("LEIA-ME.txt")?.text()).toBe(READ_ME.text);
    expect(await unzipped.value.get("garage.json")?.text()).toContain('\n  "exportedAt": "2026-11-28T14:32:00.000Z",\n');
  });

  it("reads back what it packed", async () => {
    const read = await readTakeoutFile(await packTakeout(DOCUMENT, FILES, READ_ME));
    if (!read.ok) throw new Error(read.error.key);
    expect(read.value.document).toEqual(DOCUMENT);
    expect(read.value.files.get("photos/golf/rodas-1.jpg")?.size).toBe(PHOTO.size);
    expect(read.value.files.has("thumbnails/golf/rodas-1.jpg")).toBe(true);
  });

  it("reads a takeout that was unpacked and zipped again as a folder, with what a Mac adds", async () => {
    const read = await readTakeoutFile(
      zipOf({
        "garagem-2026-11-28/": new Uint8Array(0),
        "garagem-2026-11-28/garage.json": encode(writeTakeout(DOCUMENT)),
        "garagem-2026-11-28/photos/golf/rodas-1.jpg": Uint8Array.of(1, 2, 3),
        "__MACOSX/garagem-2026-11-28/._garage.json": Uint8Array.of(0, 5, 22, 7),
        "elsewhere/photos/golf/rodas-1.jpg": Uint8Array.of(9),
      }),
    );
    if (!read.ok) throw new Error(read.error.key);
    expect(read.value.document).toEqual(DOCUMENT);
    expect([...read.value.files.keys()]).toEqual(["garage.json", "photos/golf/rodas-1.jpg"]);
    expect(read.value.files.get("photos/golf/rodas-1.jpg")?.size).toBe(3);
  });

  it("says what is wrong with a file that is not a takeout", async () => {
    expect(await problemOf(new Blob(["Modificação;Marca"]))).toEqual({ key: "takeout.problems.notZip" });
    expect(await problemOf(zipOf({ "photos/a.jpg": Uint8Array.of(1) }))).toEqual({ key: "takeout.problems.noDocument" });
    expect(await problemOf(zipOf({ "garage.json": encode('{"name":"something else"}') }))).toEqual({ key: "takeout.problems.notGarage" });
    expect(await problemOf(zipOf({ "garage.json": encode('{"app":"Garage","format":1,"exp') }))).toEqual({
      key: "takeout.problems.damaged",
    });
    const newer = JSON.stringify({ ...DOCUMENT, format: TAKEOUT_FORMAT + 1 });
    expect(await problemOf(zipOf({ "garage.json": encode(newer) }))).toEqual({ key: "takeout.problems.newerFormat" });
  });

  it("says where a takeout that was changed by hand went wrong", async () => {
    const changed = JSON.stringify({ ...DOCUMENT, cars: [{ name: 7 }] });
    const problem = await problemOf(zipOf({ "garage.json": encode(changed) }));
    expect(problem.key).toBe("takeout.problems.damagedAt");
    expect(problem.values?.where).toMatch(/^cars\[0\]/);
  });
});
