import type Dexie from "dexie";
import type { Transaction } from "dexie";
import { settingUid, termUid } from "@/domain/takeout";
import type { Term } from "@/domain/terms";

// So that two devices can bring each other's data in, every record carries an
// id that is the same on all of them and the time it was last changed, and
// what is deleted leaves a note behind. None of this is the screens' or the
// rules' business: the database stamps the records itself, whoever writes
// them, so no save can forget to.

/** What storage adds to a record. */
export interface Stamp {
  uid: string;
  updatedAt: number;
}

/** A record as it sits in storage. */
export type Stored<T> = T & Stamp;

/** Something that was deleted here, and when. */
export interface Deleted {
  uid: string;
  deletedAt: number;
}

/** A setting as it sits in storage: its key stands for its id. */
export interface StoredSetting {
  key: string;
  value: string;
  updatedAt: number;
}

/** The tables whose records carry a stamp. Remembered names don't need one: kind and name are their id, and `usedAt` their time. */
export const STAMPED = ["cars", "mods", "costs", "recurring", "readings", "services", "photos"] as const;

/** crypto.randomUUID would do, but it is missing when the app is opened over plain http (trying it from the phone on the home network). */
function newUid(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const asGiven = new WeakSet<Transaction>();

/**
 * Makes the transaction store and delete exactly what it is told to. For
 * bringing a takeout in: its records come with their own ids and times, and
 * with the notes of what was deleted.
 */
export function writeAsGiven(tx: Transaction): void {
  asGiven.add(tx);
}

/** An upgrade is not a change the person made, so it stamps nothing either. */
function leftAlone(tx: Transaction): boolean {
  return asGiven.has(tx) || tx.idbtrans.mode === "versionchange";
}

/**
 * Notes the deletion in the same transaction as the deletion itself, so both
 * happen or neither. A transaction that deletes without `deleted` in its
 * tables fails here, rather than losing the note quietly.
 */
function noteDeletion(tx: Transaction, uid: string): void {
  if (!tx.storeNames.includes("deleted")) throw new Error("A transaction that deletes records needs the 'deleted' table too");
  const note: Deleted = { uid, deletedAt: Date.now() };
  tx.table<Deleted, string>("deleted")
    .put(note)
    .catch(() => tx.abort());
}

/** Has the database stamp what is written to it and note what is deleted from it. (Dexie also tells of a deletion that found nothing to delete.) */
export function stampWrites(d: Dexie): void {
  for (const name of STAMPED) {
    const table = d.table<Partial<Stamp>>(name);
    table.hook("creating", (_key, record, tx) => {
      if (leftAlone(tx)) return;
      if (record.uid === undefined) record.uid = newUid();
      if (record.updatedAt === undefined) record.updatedAt = Date.now();
    });
    // The uid is given back because a save that replaces the whole record leaves
    // it out; the time is now, unless the save sets one itself.
    table.hook("updating", (changes: Partial<Stamp>, _key, record, tx) => {
      if (leftAlone(tx)) return undefined;
      return { uid: record.uid, updatedAt: changes.updatedAt === undefined ? Date.now() : changes.updatedAt };
    });
    table.hook("deleting", (_key, record: Partial<Stamp> | undefined, tx) => {
      if (!leftAlone(tx) && record?.uid !== undefined) noteDeletion(tx, record.uid);
    });
  }

  const settings = d.table<Partial<StoredSetting> & Pick<StoredSetting, "key">, string>("settings");
  settings.hook("creating", (_key, setting, tx) => {
    if (!leftAlone(tx) && setting.updatedAt === undefined) setting.updatedAt = Date.now();
  });
  settings.hook("updating", (changes: Partial<StoredSetting>, _key, _setting, tx) => {
    if (leftAlone(tx)) return undefined;
    return { updatedAt: changes.updatedAt === undefined ? Date.now() : changes.updatedAt };
  });
  settings.hook("deleting", (_key, setting: Pick<StoredSetting, "key"> | undefined, tx) => {
    if (!leftAlone(tx) && setting) noteDeletion(tx, settingUid(setting.key));
  });

  d.table<Term>("terms").hook("deleting", (_key, term: Term | undefined, tx) => {
    if (!leftAlone(tx) && term) noteDeletion(tx, termUid(term.kind, term.key));
  });
}

/**
 * Stamps the records that were stored before there were stamps (version 8). A
 * modification keeps the time it already had. When a setting was chosen is
 * not known, and "now" would make the device that upgraded last win every
 * setting, over choices made since on another. So it gets the earliest time
 * there is but one: the very earliest is for what nobody chose at all (see
 * `withCurrency`), and a choice should win over that.
 */
export async function stampExisting(tx: Transaction): Promise<void> {
  const now = Date.now();
  for (const name of STAMPED) {
    await tx
      .table<Partial<Stamp> & { createdAt?: unknown }>(name)
      .toCollection()
      .modify((record) => {
        record.uid = newUid();
        if (typeof record.updatedAt !== "number") record.updatedAt = typeof record.createdAt === "number" ? record.createdAt : now;
      });
  }
  await tx.table("settings").toCollection().modify({ updatedAt: 1 });
}
