import { describe, expect, it } from "vitest";
import { decodeText, isPlainText, isWorkbook } from "./text-file";

const utf16le = (text: string) =>
  new Uint8Array([0xff, 0xfe, ...[...text].flatMap((char) => [char.charCodeAt(0) & 0xff, char.charCodeAt(0) >> 8])]);

const utf16be = (text: string) =>
  new Uint8Array([0xfe, 0xff, ...[...text].flatMap((char) => [char.charCodeAt(0) >> 8, char.charCodeAt(0) & 0xff])]);

describe("text of a saved spreadsheet", () => {
  it("reads UTF-8, with or without the mark at the start", () => {
    const bytes = new TextEncoder().encode("Modificação;Preço");
    expect(decodeText(bytes)).toBe("Modificação;Preço");
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...bytes]))).toBe("Modificação;Preço");
    expect(decodeText(new Uint8Array())).toBe("");
  });

  it("reads the old Windows encoding Excel still saves CSV in", () => {
    // "Peça;Instalação" as Excel on a Brazilian Windows writes it
    const bytes = new Uint8Array([0x50, 0x65, 0xe7, 0x61, 0x3b, 0x49, 0x6e, 0x73, 0x74, 0x61, 0x6c, 0x61, 0xe7, 0xe3, 0x6f]);
    expect(decodeText(bytes)).toBe("Peça;Instalação");
  });

  it("reads Excel's Unicode text", () => {
    expect(decodeText(utf16le("Peça\tPreço"))).toBe("Peça\tPreço");
    expect(decodeText(utf16be("Peça\tPreço"))).toBe("Peça\tPreço");
  });

  it("tells a workbook from a text file", () => {
    expect(isWorkbook(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]))).toBe(true); // xlsx, numbers
    expect(isWorkbook(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1]))).toBe(true); // xls
    expect(isWorkbook(new TextEncoder().encode("PK;Peça\n"))).toBe(false);
    expect(isWorkbook(new Uint8Array())).toBe(false);
  });

  it("tells text from a file that is something else", () => {
    expect(isPlainText("Peça;Valor\r\nRodas\t1,5\n")).toBe(true);
    expect(isPlainText("")).toBe(true);
    // the start of a JPEG, read as if it were text
    expect(isPlainText(decodeText(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01])))).toBe(false);
  });
});
