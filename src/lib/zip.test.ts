import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { unzipFiles, zipFiles } from "./zip";

/** Every byte value, over and over: what text would never hold. */
function binary(length: number) {
  return Uint8Array.from({ length }, (_, i) => (i * 7) % 256);
}

async function bytesOf(blob: Blob | undefined): Promise<Uint8Array> {
  if (!blob) throw new Error("the file is not in the archive");
  return new Uint8Array(await blob.arrayBuffer());
}

async function unzipped(archive: Blob): Promise<Map<string, Blob>> {
  const result = await unzipFiles(archive);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe("zip archives", () => {
  it("gives back every file it packed, byte for byte", async () => {
    const photo = binary(70_000);
    const text = "Olá, garagem! ".repeat(2000);
    const archive = await zipFiles([
      { path: "garage.json", blob: new Blob([text], { type: "application/json" }) },
      { path: "photos/golf/rodas.jpg", blob: new Blob([photo], { type: "image/jpeg" }) },
      { path: "empty.txt", blob: new Blob([]) },
    ]);
    expect(archive.type).toBe("application/zip");
    const files = await unzipped(archive);
    expect([...files.keys()]).toEqual(["garage.json", "photos/golf/rodas.jpg", "empty.txt"]);
    expect(await files.get("garage.json")?.text()).toBe(text);
    expect(await bytesOf(files.get("photos/golf/rodas.jpg"))).toEqual(photo);
    expect(files.get("empty.txt")?.size).toBe(0);
  });

  it("compresses text and leaves images as they are", async () => {
    const text = "the same line again and again\n".repeat(5000);
    const asText = await zipFiles([{ path: "a.txt", blob: new Blob([text], { type: "text/plain" }) }]);
    const asImage = await zipFiles([{ path: "a.jpg", blob: new Blob([text], { type: "image/jpeg" }) }]);
    expect(asText.size).toBeLessThan(text.length / 10);
    expect(asImage.size).toBeGreaterThan(text.length);
  });

  it("keeps paths with accents, spaces and emoji", async () => {
    const paths = ["fotos/São João/rodas novas.jpg", "fotos/🚗 Projeto/antes – depois.jpg", "LEIA-ME.txt"];
    const archive = await zipFiles(paths.map((path) => ({ path, blob: new Blob([path]) })));
    const files = await unzipped(archive);
    expect([...files.keys()]).toEqual(paths);
    expect(await files.get(paths[1])?.text()).toBe(paths[1]);
  });

  it("reads archives other programs made, leaving their folder entries out", async () => {
    const archive = zipSync({ "photos/": new Uint8Array(0), "photos/a.jpg": binary(300), "garage.json": new TextEncoder().encode("{}") });
    const files = await unzipped(new Blob([archive.slice()]));
    expect([...files.keys()].sort()).toEqual(["garage.json", "photos/a.jpg"]);
  });

  it("packs nothing into an archive that opens empty", async () => {
    expect((await unzipped(await zipFiles([]))).size).toBe(0);
  });

  it("says a file is not a zip instead of failing: a photo, a text, nothing at all, a zip cut short", async () => {
    expect(await unzipFiles(new Blob([binary(5000)]))).toEqual({ ok: false, error: "notZip" });
    expect(await unzipFiles(new Blob(["garage.json"]))).toEqual({ ok: false, error: "notZip" });
    expect(await unzipFiles(new Blob([]))).toEqual({ ok: false, error: "notZip" });
    const whole = await zipFiles([{ path: "garage.json", blob: new Blob(["{}".repeat(500)]) }]);
    expect(await unzipFiles(whole.slice(0, whole.size - 30))).toEqual({ ok: false, error: "notZip" });
  });

  it("refuses an archive bigger than the limit, or one that unpacks to more than it", async () => {
    // a megabyte of zeros in each file packs into about a kilobyte
    const zeros = new Uint8Array(1_000_000);
    const small = new Blob([zipSync({ a: zeros, b: zeros, c: zeros }).slice()]);
    expect(small.size).toBeLessThan(10_000);
    expect((await unzipped(small)).size).toBe(3);
    expect(await unzipFiles(small, 2_500_000)).toEqual({ ok: false, error: "tooBig" });
    expect(await unzipFiles(small, 1000)).toEqual({ ok: false, error: "tooBig" });
  });
});
