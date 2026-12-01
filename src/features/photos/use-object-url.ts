import { useEffect } from "react";
import { holdUrl, urlFor } from "./object-urls";

/**
 * An address the browser can show the picture `blob` at, valid while the
 * component lives. `key` names the picture, e.g. "photo-12-thumb". (A render
 * that is thrown away without committing makes an address nobody lets go of;
 * that is rare and small.)
 */
export function useObjectUrl(key: string, blob: Blob | undefined): string | undefined {
  useEffect(() => (blob ? holdUrl(key, blob) : undefined), [key, blob]);
  return blob ? urlFor(key, blob) : undefined;
}
