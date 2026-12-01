/** Accepts "example.com/part" as well as full addresses; returns "" if it is not a web link. */
export function normalizeUrl(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : "https://" + s;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return "";
    return url.toString();
  } catch {
    return "";
  }
}

/** "ebay.com" for "https://www.ebay.com/itm/1". */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
