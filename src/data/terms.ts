import { useLiveQuery } from "dexie-react-hooks";
import { recentFirst, toTerms, type Term, type TermEntry } from "@/domain/terms";
import { db } from "./db";

const NO_TERMS: Term[] = [];

/**
 * Puts the names on their lists: a new name is added, a known one moves to
 * the front and keeps the spelling it was first saved with. Empty names are
 * ignored. Cars and modifications call this inside their own save, so it is
 * all or nothing. `usedAt` is when the names were used: now, unless said.
 */
export function rememberTerms(entries: TermEntry[], d = db, usedAt = Date.now()): Promise<void> {
  return d.transaction("rw", d.terms, async () => {
    for (const term of toTerms(entries, usedAt)) {
      const known = await d.terms.where("[kind+key]").equals([term.kind, term.key]).first();
      if (known) await d.terms.update(known.id, { usedAt: term.usedAt });
      else await d.terms.add(term);
    }
  });
}

/** Takes a name off its list. Cars and modifications that use the name keep it. */
export function forgetTerm(id: number, d = db): Promise<void> {
  return d.transaction("rw", d.terms, d.deleted, () => d.terms.delete(id));
}

/** Every remembered name, the most recently used first; empty while loading. */
export function useTerms(): Term[] {
  return useLiveQuery(async () => recentFirst(await db.terms.toArray()), [], NO_TERMS);
}
