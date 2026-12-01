import { afterEach, describe, expect, it, vi } from "vitest";
import { saveFile, saveTextFile } from "./save-file";

/** The parts of a browser that saving a file touches, with what was done to them. */
function browser(options: { phone: boolean; share?: (data: ShareData) => Promise<void> }) {
  const downloads: { name: string; href: string }[] = [];
  const link = {
    href: "",
    download: "",
    click: () => downloads.push({ name: link.download, href: link.href }),
    remove: vi.fn(),
  };
  const files = new Map<string, Blob>();
  vi.stubGlobal("window", { matchMedia: () => ({ matches: options.phone }) });
  vi.stubGlobal("document", { createElement: () => link, body: { appendChild: vi.fn() } });
  vi.stubGlobal("navigator", options.share ? { canShare: () => true, share: options.share } : {});
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    const url = "blob:" + files.size;
    if (blob instanceof Blob) files.set(url, blob);
    return url;
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => void files.delete(url));
  return { downloads, files };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("saving a file", () => {
  it("downloads a text file under its name on a computer, and lets go of it a minute later", async () => {
    vi.useFakeTimers();
    const { downloads, files } = browser({ phone: false });
    await saveTextFile("garagem.csv", "Peça;Valor", "text/csv");
    expect(downloads).toEqual([{ name: "garagem.csv", href: "blob:0" }]);
    const saved = files.get("blob:0");
    expect(saved?.type).toBe("text/csv");
    expect(await saved?.text()).toBe("Peça;Valor");
    vi.advanceTimersByTime(60_000);
    expect(files.size).toBe(0);
  });

  it("downloads on a computer even when it could share", async () => {
    const share = vi.fn(() => Promise.resolve());
    const { downloads } = browser({ phone: false, share });
    await saveTextFile("a.csv", "a", "text/csv");
    expect(share).not.toHaveBeenCalled();
    expect(downloads).toHaveLength(1);
  });

  it("opens the share sheet with the text file on a phone", async () => {
    const shared: File[] = [];
    const { downloads } = browser({ phone: true, share: (data) => Promise.resolve(void shared.push(...(data.files || []))) });
    await saveTextFile("garagem.csv", "Peça;Valor", "text/csv");
    expect(downloads).toEqual([]);
    expect(shared.map((file) => [file.name, file.type])).toEqual([["garagem.csv", "text/csv"]]);
    expect(await shared[0].text()).toBe("Peça;Valor");
  });

  it("downloads on a phone that cannot share files", async () => {
    const { downloads } = browser({ phone: true });
    await saveTextFile("a.csv", "a", "text/csv");
    expect(downloads).toHaveLength(1);
  });

  it("takes a closed share sheet for a choice, and any other failure for a failure", async () => {
    browser({ phone: true, share: () => Promise.reject(new DOMException("closed", "AbortError")) });
    await expect(saveTextFile("a.csv", "a", "text/csv")).resolves.toBeUndefined();
    browser({ phone: true, share: () => Promise.reject(new DOMException("too late", "NotAllowedError")) });
    await expect(saveTextFile("a.csv", "a", "text/csv")).rejects.toThrow("too late");
  });

  it("hands over any file the same way, and says whether it went somewhere", async () => {
    const archive = new File([Uint8Array.of(80, 75, 3, 4)], "garagem-2026-11-28.zip", { type: "application/zip" });
    const { downloads, files } = browser({ phone: false });
    expect(await saveFile(archive)).toBe(true);
    expect(downloads).toEqual([{ name: "garagem-2026-11-28.zip", href: "blob:0" }]);
    expect(files.get("blob:0")).toBe(archive);

    const share = vi.fn(() => Promise.resolve());
    browser({ phone: true, share });
    expect(await saveFile(archive)).toBe(true);
    expect(share).toHaveBeenCalledWith({ files: [archive] });

    browser({ phone: true, share: () => Promise.reject(new DOMException("closed", "AbortError")) });
    expect(await saveFile(archive)).toBe(false);
  });
});
