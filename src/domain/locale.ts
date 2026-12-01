/** The region of a language tag ("BR" for "pt-BR"), guessed from the language when the tag has none; undefined when it can't be told. */
export function regionOf(locale: string): string | undefined {
  try {
    const parsed = new Intl.Locale(locale);
    return parsed.region || parsed.maximize().region;
  } catch {
    return undefined;
  }
}

/** The phone's preferred language, e.g. "pt-BR". Falls back to US English outside a browser. */
export function phoneLocale(): string {
  if (typeof navigator === "undefined") return "en-US";
  return navigator.languages?.[0] || navigator.language || "en-US";
}
