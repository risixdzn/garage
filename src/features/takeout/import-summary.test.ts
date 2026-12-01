import { describe, expect, it } from "vitest";
import { TAKEOUT_KINDS, type ChangeCount, type ImportPreview, type TakeoutKind } from "@/domain/takeout";
import { deletesSomething, summaryLines } from "./import-summary";

const NONE: ChangeCount = { added: 0, updated: 0, removed: 0 };

/** A preview where only the kinds given change, and the settings and saved names given. */
function preview(changes: Partial<Record<TakeoutKind, Partial<ChangeCount>>>, also: Partial<ImportPreview["also"]> = {}): ImportPreview {
  const all = { cars: NONE, mods: NONE, costs: NONE, recurring: NONE, readings: NONE, services: NONE, photos: NONE };
  for (const kind of TAKEOUT_KINDS) all[kind] = { ...NONE, ...changes[kind] };
  return { exportedAt: "2026-11-28T14:32:00.000Z", changes: all, also: { settings: 0, savedNames: 0, ...also }, missingPhotos: 0 };
}

describe("the summary of an import", () => {
  it("has no lines when nothing changes", () => {
    expect(summaryLines(preview({}))).toEqual([]);
    expect(deletesSomething(summaryLines(preview({})))).toBe(false);
  });

  it("says what is new, updated and deleted on a line each, with only the kinds that have something", () => {
    const lines = summaryLines(preview({ mods: { added: 3, updated: 1 }, photos: { added: 2 }, costs: { removed: 2 } }));
    expect(lines).toEqual([
      {
        change: "added",
        counts: [
          { kind: "mods", count: 3 },
          { kind: "photos", count: 2 },
        ],
      },
      { change: "updated", counts: [{ kind: "mods", count: 1 }] },
      { change: "removed", counts: [{ kind: "costs", count: 2 }] },
    ]);
    expect(deletesSomething(lines)).toBe(true);
  });

  it("leaves out a change that touches nothing", () => {
    const lines = summaryLines(preview({ readings: { updated: 4 } }));
    expect(lines).toEqual([{ change: "updated", counts: [{ kind: "readings", count: 4 }] }]);
    expect(deletesSomething(lines)).toBe(false);
  });

  it("names the kinds in the order a garage is read: the cars, what is on them, the photos", () => {
    const everything = Object.fromEntries(TAKEOUT_KINDS.map((kind) => [kind, { added: 1 }]));
    const [line] = summaryLines(preview(everything));
    expect(line.counts.map((each) => each.kind)).toEqual(["cars", "mods", "costs", "recurring", "readings", "services", "photos"]);
  });

  it("says last what changes beside the records: settings and saved names", () => {
    expect(summaryLines(preview({ cars: { added: 1 } }, { settings: 1, savedNames: 3 }))).toEqual([
      { change: "added", counts: [{ kind: "cars", count: 1 }] },
      {
        change: "also",
        counts: [
          { kind: "settings", count: 1 },
          { kind: "savedNames", count: 3 },
        ],
      },
    ]);
  });

  it("is not empty when only a setting or a saved name changes", () => {
    const lines = summaryLines(preview({}, { savedNames: 2 }));
    expect(lines).toEqual([{ change: "also", counts: [{ kind: "savedNames", count: 2 }] }]);
    expect(deletesSomething(lines)).toBe(false);
  });
});
