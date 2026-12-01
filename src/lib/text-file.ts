/**
 * Whether a file is a workbook (Excel's xlsx and xls, Numbers) rather than
 * text: those start with the mark of a zip archive or of an old Office file.
 */
export function isWorkbook(bytes: Uint8Array): boolean {
  const starts = (...mark: number[]) => mark.every((byte, i) => bytes[i] === byte);
  return starts(0x50, 0x4b, 0x03, 0x04) || starts(0xd0, 0xcf, 0x11, 0xe0);
}

/** Whether decoded bytes read as text: a photo or any other file that isn't text decodes into control characters no spreadsheet writes. */
export function isPlainText(text: string): boolean {
  const allowed = [9, 10, 13]; // tab, line feed, carriage return
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 32 && !allowed.includes(code)) return false;
  }
  return true;
}

/**
 * The text of a file a spreadsheet saved. Newer ones write UTF-8; Excel's
 * "Unicode text" is UTF-16; and a plain "CSV" from Excel on Windows is still in
 * the old Western encoding, which is what anything that isn't valid UTF-8 is
 * taken for, so "Modificação" doesn't arrive as "ModificaÃ§Ã£o" or worse.
 */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
