import { describe, expect, it } from "vitest";
import { currencyForLocale } from "./currencies";
import { amountToInput, currencySymbol, decimalMark, formatMoney, parseAmount } from "./money";

describe("money", () => {
  it("picks a currency from the language", () => {
    expect(currencyForLocale("pt-BR")).toBe("BRL");
    expect(currencyForLocale("en-US")).toBe("USD");
    expect(currencyForLocale("en-GB")).toBe("GBP");
    expect(currencyForLocale("de-DE")).toBe("EUR");
    expect(currencyForLocale("pt")).toBe("BRL");
    expect(currencyForLocale("ja")).toBe("JPY");
    expect(currencyForLocale("es-419")).toBe("USD");
    expect(currencyForLocale("???")).toBe("USD");
  });
  it("reads amounts however they are typed", () => {
    for (const locale of ["en-US", "pt-BR"]) {
      expect(parseAmount("1250", locale)).toBe(1250);
      expect(parseAmount("1250.50", locale)).toBe(1250.5);
      expect(parseAmount("1250,50", locale)).toBe(1250.5);
      expect(parseAmount("1.250,50", locale)).toBe(1250.5);
      expect(parseAmount("1,250.50", locale)).toBe(1250.5);
      expect(parseAmount("1.250.000", locale)).toBe(1250000);
      expect(parseAmount("1,250,000", locale)).toBe(1250000);
      expect(parseAmount("R$ 89,9", locale)).toBe(89.9);
      expect(parseAmount("89.90 USD", locale)).toBe(89.9);
      expect(parseAmount("0,5", locale)).toBe(0.5);
      expect(parseAmount(",5", locale)).toBe(0.5);
      expect(parseAmount("0.125", locale)).toBe(0.125);
      expect(parseAmount("0,125", locale)).toBe(0.125);
      expect(parseAmount(".500", locale)).toBe(0.5);
      expect(parseAmount("1 250,50", locale)).toBe(1250.5); // narrow no-break space grouping
      expect(parseAmount("1’250.50", locale)).toBe(1250.5); // Swiss grouping
      expect(parseAmount("", locale)).toBeUndefined();
      expect(parseAmount("abc", locale)).toBeUndefined();
      expect(parseAmount("-50", locale)).toBeUndefined();
      expect(parseAmount("1e3", locale)).toBeUndefined();
      expect(parseAmount("1/2", locale)).toBeUndefined();
      expect(parseAmount("1..5", locale)).toBeUndefined();
      expect(parseAmount("Rs. 1250", locale)).toBe(1250);
      expect(parseAmount("10.5.", locale)).toBe(10.5);
      expect(parseAmount("10,", locale)).toBe(10);
      expect(parseAmount(".", locale)).toBeUndefined();
    }
    // one mark followed by three digits: the phone's language decides
    expect(parseAmount("1.250", "pt-BR")).toBe(1250);
    expect(parseAmount("1,250", "pt-BR")).toBe(1.25);
    expect(parseAmount("1,250", "en-US")).toBe(1250);
    expect(parseAmount("1.250", "en-US")).toBe(1.25);
    expect(parseAmount("12.500", "ar-KW")).toBe(12.5); // three-decimal currency, typed with its own decimal mark
    // other scripts
    expect(parseAmount("١٢٥٠٫٥", "ar-EG")).toBe(1250.5); // Arabic digits and decimal mark
    expect(parseAmount("١٬٢٥٠٫٥٠", "ar-EG")).toBe(1250.5);
    expect(parseAmount("۱۲۵۰", "fa-IR")).toBe(1250); // Persian
    expect(parseAmount("१२५०.५", "hi-IN")).toBe(1250.5); // Devanagari
  });
  it("formats with a currency", () => {
    expect(formatMoney(1234.5, "USD", "en-US")).toBe("$1,234.50");
    expect(formatMoney(1234.5, "BRL", "pt-BR").replace(/\s/g, " ")).toBe("R$ 1.234,50");
    expect(formatMoney(9783.28, "BRL", "pt-BR", 0).replace(/\s/g, " ")).toBe("R$ 9.783");
    expect(amountToInput(1250.5, "pt-BR")).toBe("1250,5");
    expect(parseAmount(amountToInput(1250.5, "pt-BR"), "pt-BR")).toBe(1250.5);
    for (const locale of [
      "en-US",
      "pt-BR",
      "de-DE",
      "fr-FR",
      "ja-JP",
      "ar-EG",
      "ar-SA",
      "fa-IR",
      "hi-IN",
      "mr-IN",
      "bn-BD",
      "ne-NP",
      "my-MM",
      "de-CH",
    ]) {
      for (const amount of [0.5, 5000, 1250.5, 1234.56, 1000000, 12.34, 0.125, 1.255, 12.5, 1.25, 999.999]) {
        expect(amountToInput(amount, locale), locale).toMatch(/^[0-9.,]+$/);
        expect(parseAmount(amountToInput(amount, locale), locale), locale + " " + amount).toBe(amount);
      }
    }
  });
  it("knows symbols and decimal marks", () => {
    expect(currencySymbol("BRL", "pt-BR")).toBe("R$");
    expect(currencySymbol("EUR", "en-US")).toBe("€");
    expect(decimalMark("pt-BR")).toBe(",");
    expect(decimalMark("en-US")).toBe(".");
    expect(decimalMark("ar-EG")).toBe(".");
  });
});
