/** An amount with its currency; `decimals` when given (0 for whole units), else the currency's own. */
export function formatMoney(amount: number, currency: string, locale: string, decimals?: number): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

/** "R$", "€", "US$"… as the given language writes it. */
export function currencySymbol(currency: string, locale: string): string {
  const parts = new Intl.NumberFormat(locale, { style: "currency", currency }).formatToParts(0);
  const symbol = parts.find((p) => p.type === "currency");
  return symbol ? symbol.value : currency;
}

/** "Brazilian Real" for "BRL", in the given language. */
export function currencyName(currency: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "currency" }).of(currency) || currency;
  } catch {
    return currency;
  }
}

/** "," or "." — what the given language puts before the cents. */
export function decimalMark(locale: string): string {
  try {
    const parts = new Intl.NumberFormat(locale, { numberingSystem: "latn" }).formatToParts(1.5);
    return parts.some((p) => p.type === "decimal" && p.value === ",") ? "," : ".";
  } catch {
    return ".";
  }
}

/**
 * A stored amount as text for an input field: the language's decimal mark, no
 * grouping, and always the digits 0-9 so that it reads back the same.
 */
export function amountToInput(amount: number | undefined, locale: string): string {
  if (amount === undefined) return "";
  return amount.toLocaleString(locale, { useGrouping: false, maximumFractionDigits: 6, numberingSystem: "latn" });
}

/**
 * Reads an amount however it was typed: "1250", "1250.50", "1250,50",
 * "1.250,50", "1,250.50", "R$ 1 250", in the digits of any script.
 * Returns undefined if it is not a plain, positive number.
 *
 * With one "." or ",", the language decides: its own decimal mark is a decimal
 * mark ("1,250" is 1.25 in Brazil and 1250 in the US); the other mark followed
 * by exactly three digits is a thousands separator.
 */
export function parseAmount(raw: string, locale: string): number | undefined {
  const text = stripDecorations(toLatinDigits(raw));
  if (text === undefined) return undefined;
  const decimalAt = findDecimalMark(text, locale);
  const whole = (decimalAt >= 0 ? text.slice(0, decimalAt) : text).replace(/[.,]/g, "");
  const fraction = decimalAt >= 0 ? text.slice(decimalAt + 1) : "";
  const amount = Number((whole || "0") + (fraction ? "." + fraction : ""));
  return Number.isFinite(amount) ? amount : undefined;
}

/** Digits of any script (Arabic, Persian, Devanagari…) as 0-9, and the Arabic decimal and thousands marks as "." and ",". */
function toLatinDigits(raw: string): string {
  return raw
    .replace(/\p{Nd}/gu, (digit) => String(digitValue(digit)))
    .replace(/\u066B/g, ".")
    .replace(/\u066C/g, ",");
}

/** The value 0-9 of a decimal digit in any script: every script's digits sit in a run of ten. */
function digitValue(digit: string): number {
  const code = digit.codePointAt(0) as number;
  for (let back = 0; back <= 9; back++) {
    // the zero of the run is the last code point, going down, that is still a digit
    if (!/\p{Nd}/u.test(String.fromCodePoint(code - back - 1))) return back;
  }
  return 0;
}

/**
 * Only the digits and marks of an amount: no grouping spaces or apostrophes, no
 * currency symbol or code around it. Undefined for a negative number or anything
 * else that is not an amount.
 */
function stripDecorations(text: string): string | undefined {
  if (/[-\u2212]/.test(text)) return undefined;
  let s = text.replace(/[\s\u00A0\u202F'\u2019]/g, "");
  // a symbol or code in front ("R$", "Rs.") goes, with any dot that belongs to it…
  const lead = s.slice(0, s.search(/[0-9]|$/));
  if (/[^.,]/.test(lead)) s = s.slice(lead.length);
  // …and so does anything after the last digit ("USD", or a mark typed but not yet followed by cents)
  s = s.replace(/[^0-9]+$/, "");
  if (!/^[0-9.,]+$/.test(s) || /[.,]{2}/.test(s)) return undefined;
  return s;
}

/** Where the decimal mark is in digits-and-marks text, or -1 if there is none. */
function findDecimalMark(s: string, locale: string): number {
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) return Math.max(lastComma, lastDot); // both used: the last one is decimal
  const at = Math.max(lastComma, lastDot);
  if (at < 0) return -1;
  const mark = s[at];
  if (s.split(mark).length > 2) return -1; // the same mark more than once: grouping, as in 1.250.000
  const whole = s.slice(0, at);
  const digitsAfter = s.length - 1 - at;
  const isGrouping = mark !== decimalMark(locale) && digitsAfter === 3 && whole !== "" && !/^0+$/.test(whole);
  return isGrouping ? -1 : at;
}
