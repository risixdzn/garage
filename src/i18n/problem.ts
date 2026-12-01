import type { ParseKeys, TFunction } from "i18next";

/**
 * Something the person has to fix, as a text key and the values for its
 * placeholders. Rules return this; the screen turns it into words, so the
 * message follows the language even if it changes while it is shown.
 */
export interface Problem {
  key: ParseKeys;
  values?: Record<string, string>;
}

export const problem = (key: ParseKeys, values?: Record<string, string>): Problem => ({ key, values });

/** The problem in words. */
export function problemText(t: TFunction, { key, values }: Problem): string {
  // t's typings check each key's placeholders separately, which a key only known at run time can't satisfy
  const translate = t as unknown as (key: string, values?: Record<string, string>) => string;
  return translate(key, values);
}
