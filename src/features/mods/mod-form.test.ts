import { describe, expect, it } from "vitest";
import type { Mod } from "@/domain/mod";
import { namesByKind } from "@/domain/terms";
import {
  addExpenseIdea,
  addLink,
  addLinkLabel,
  addNeed,
  removeNeed,
  addPhotoDrafts,
  photoChanges,
  removePhoto,
  canRemoveLink,
  chooseStatus,
  expensesTotal,
  initialModForm,
  installReadingOf,
  removeExpense,
  removeLink,
  setStepDate,
  toModDraft,
  updateExpense,
  updateLink,
} from "./mod-form";

const TODAY = "2026-11-22";
/** No names saved yet. */
const NONE = namesByKind([]);
const mod: Mod = {
  id: 3,
  carId: 1,
  name: "Spoiler",
  brand: "APR",
  category: "Exterior",
  priority: "high",
  status: "bought",
  dates: { planned: "2026-10-01", bought: "2026-10-10" },
  expenses: [
    { label: "Part", amount: 1200 },
    { label: "Paint", amount: 350.5 },
  ],
  notes: "n",
  links: [{ url: "https://ebay.com/itm/1", label: "eBay" }],
  dependsOn: [5, 9],
  createdAt: 1,
  updatedAt: 2,
};

describe("modification form", () => {
  it("a new modification starts as planned today, with one empty expense and link", () => {
    const form = initialModForm({ today: TODAY, locale: "en-US" });
    expect(form).toMatchObject({ name: "", status: "planned", dates: { planned: TODAY }, plannedIsGuess: true, notes: "" });
    expect(form).toMatchObject({ brand: "", category: "", priority: "medium", dependsOn: [] });
    expect(form.expenses).toHaveLength(1);
    expect(form.links).toHaveLength(1);
  });

  it("an existing one comes back unchanged when saved untouched", () => {
    const form = initialModForm({ mod, today: TODAY, locale: "pt-BR" });
    expect(form.expenses.map((row) => row.amount)).toEqual(["1200", "350,5"]);
    const result = toModDraft(form, "pt-BR", NONE);
    expect(result.ok && result.value).toEqual({
      name: "Spoiler",
      brand: "APR",
      category: "Exterior",
      priority: "high",
      status: "bought",
      dates: { planned: "2026-10-01", bought: "2026-10-10" },
      expenses: mod.expenses,
      notes: "n",
      links: mod.links,
      dependsOn: [5, 9],
    });
  });

  it("takes back the guessed planned date when a new one is set straight to another step", () => {
    const installed = chooseStatus(initialModForm({ today: TODAY, locale: "en-US" }), "installed", TODAY);
    expect(installed.dates).toEqual({ installed: TODAY });
    const back = chooseStatus(installed, "planned", TODAY);
    expect(back.dates).toEqual({ planned: TODAY, installed: TODAY });
  });

  it("keeps a planned date the person picked", () => {
    const picked = setStepDate(initialModForm({ today: TODAY, locale: "en-US" }), "planned", "2026-01-01");
    expect(chooseStatus(picked, "bought", TODAY).dates).toEqual({ planned: "2026-01-01", bought: TODAY });
  });

  it("moving back and forth loses nothing until save, which drops later steps", () => {
    let form = initialModForm({ mod, today: TODAY, locale: "en-US" });
    form = chooseStatus(form, "installed", TODAY);
    form = setStepDate(form, "installed", "2026-11-02");
    form = chooseStatus(form, "planned", TODAY);
    expect(form.dates).toEqual({ planned: "2026-10-01", bought: "2026-10-10", installed: "2026-11-02" });
    const result = toModDraft(form, "en-US", NONE);
    expect(result.ok && result.value.dates).toEqual({ planned: "2026-10-01" });
    form = chooseStatus(form, "installed", TODAY);
    expect(form.dates.installed).toBe("2026-11-02");
  });

  it("edits expense rows by key; removing the last leaves one empty row", () => {
    let form = initialModForm({ today: TODAY, locale: "en-US" });
    form = addExpenseIdea(form, "Part");
    form = addExpenseIdea(form, "Paint");
    expect(form.expenses.map((row) => row.label)).toEqual(["Part", "Paint"]);
    const [part, paint] = form.expenses;
    form = updateExpense(form, paint.key, { amount: "350" });
    form = updateExpense(form, part.key, { amount: "1.200,00" });
    expect(expensesTotal(form, "pt-BR")).toBe(1550);
    form = removeExpense(form, part.key);
    expect(form.expenses.map((row) => row.label)).toEqual(["Paint"]);
    form = removeExpense(form, paint.key);
    expect(form.expenses).toHaveLength(1);
    expect(form.expenses[0]).toMatchObject({ label: "", amount: "" });
  });

  it("edits link rows by key", () => {
    let form = addLink(initialModForm({ today: TODAY, locale: "en-US" }));
    const [first, second] = form.links;
    form = updateLink(form, second.key, { url: "ebay.com/x" });
    form = removeLink(form, first.key);
    expect(form.links.map((row) => row.url)).toEqual(["ebay.com/x"]);
    expect(canRemoveLink(form)).toBe(false);
    expect(removeLink(form, form.links[0].key)).toBe(form); // the last row stays
  });

  it("a tapped label names the first link without one, or starts a new link", () => {
    let form = initialModForm({ today: TODAY, locale: "en-US" });
    form = addLinkLabel(form, "Shop");
    expect(form.links.map((row) => row.label)).toEqual(["Shop"]);
    form = addLinkLabel(form, "Forum");
    expect(form.links.map((row) => row.label)).toEqual(["Shop", "Forum"]);
  });

  it("picks and drops the modifications it needs", () => {
    let form = initialModForm({ mod, today: TODAY, locale: "en-US" });
    form = addNeed(form, 12);
    expect(form.dependsOn).toEqual([5, 9, 12]);
    expect(addNeed(form, 9)).toBe(form); // already picked
    form = removeNeed(form, 5);
    expect(form.dependsOn).toEqual([9, 12]);
    const result = toModDraft(form, "en-US", NONE);
    expect(result.ok && result.value.dependsOn).toEqual([9, 12]);
  });

  it("writes names that are already on a list the way the list spells them", () => {
    let form = { ...initialModForm({ today: TODAY, locale: "pt-BR" }), name: "Molas", brand: "eibach ", category: "suspensao" };
    form = updateExpense(form, form.expenses[0].key, { label: "peca", amount: "900" });
    form = updateLink(form, form.links[0].key, { url: "loja.example/molas", label: "LOJA DO ZÉ" });
    const names = { ...NONE, brand: ["Eibach"], category: ["Freios", "Suspensão"], expenseLabel: ["Peça"], linkLabel: ["Loja do Zé"] };
    const result = toModDraft(form, "pt-BR", names);
    expect(result.ok && result.value).toMatchObject({
      brand: "Eibach",
      category: "Suspensão",
      expenses: [{ label: "Peça", amount: 900 }],
      links: [{ url: "https://loja.example/molas", label: "Loja do Zé" }],
    });
    // a name that is not on the list yet is kept as typed
    const fresh = toModDraft({ ...form, brand: "H&R" }, "pt-BR", names);
    expect(fresh.ok && fresh.value.brand).toBe("H&R");
  });

  it("turns typed text into a clean modification", () => {
    let form = { ...initialModForm({ today: TODAY, locale: "en-US" }), name: "  Exhaust ", notes: " loud " };
    form = { ...form, brand: " HKS ", category: "  Wheels  &  tires ", priority: "low" };
    form = updateLink(form, form.links[0].key, { url: " ebay.com/itm/9 ", label: " cheap " });
    form = updateExpense(form, form.expenses[0].key, { label: " Part ", amount: "450" });
    const result = toModDraft(form, "en-US", NONE);
    expect(result.ok && result.value).toEqual({
      name: "Exhaust",
      brand: "HKS",
      category: "Wheels & tires",
      priority: "low",
      status: "planned",
      dates: { planned: TODAY },
      expenses: [{ label: "Part", amount: 450 }],
      notes: "loud",
      links: [{ url: "https://ebay.com/itm/9", label: "cheap" }],
      dependsOn: [],
    });
  });

  it("says what to fix, in order: name, links, expenses, dates", () => {
    const base = { ...initialModForm({ today: TODAY, locale: "en-US" }), name: "X" };
    expect(toModDraft({ ...base, name: " " }, "en-US", NONE)).toEqual({ ok: false, error: { key: "modForm.errors.needName" } });
    const badLink = updateLink(base, base.links[0].key, { url: "not a link" });
    expect(toModDraft(badLink, "en-US", NONE)).toEqual({
      ok: false,
      error: { key: "modForm.errors.badLink", values: { typed: "not a link" } },
    });
    const noAmount = updateExpense(base, base.expenses[0].key, { label: "Paint" });
    expect(toModDraft(noAmount, "en-US", NONE)).toEqual({
      ok: false,
      error: { key: "modForm.errors.needAmount", values: { label: "Paint" } },
    });
    const badAmount = updateExpense(base, base.expenses[0].key, { amount: "abc" });
    expect(toModDraft(badAmount, "en-US", NONE)).toEqual({
      ok: false,
      error: { key: "modForm.errors.badAmount", values: { typed: "abc" } },
    });
    const badDate = setStepDate(base, "planned", "0002-01-01");
    expect(toModDraft(badDate, "en-US", NONE)).toEqual({ ok: false, error: { key: "modForm.errors.badDate.planned" } });
  });
  it("starts the expected cost from the stored estimate, or from what a planned one adds up to", () => {
    expect(initialModForm({ today: TODAY, locale: "en-US" }).estimate).toBe("");
    expect(initialModForm({ mod, today: TODAY, locale: "en-US" }).estimate).toBe(""); // bought before estimates were kept
    expect(initialModForm({ mod: { ...mod, estimate: 1400.5 }, today: TODAY, locale: "pt-BR" }).estimate).toBe("1400,5");
    const planned: Mod = { ...mod, status: "planned", dates: { planned: "2026-10-01" } };
    expect(initialModForm({ mod: planned, today: TODAY, locale: "pt-BR" }).estimate).toBe("1550,5");
    expect(initialModForm({ mod: { ...planned, expenses: [] }, today: TODAY, locale: "pt-BR" }).estimate).toBe("");
  });

  it("keeps the expected cost only past Planned, and what was planned survives the real price going in", () => {
    const planned: Mod = { ...mod, status: "planned", dates: { planned: "2026-10-01" } };
    let form = initialModForm({ mod: planned, today: TODAY, locale: "en-US" });
    let result = toModDraft(form, "en-US", NONE);
    expect(result.ok && result.value.estimate).toBeUndefined(); // never kept while planned
    form = chooseStatus(form, "bought", TODAY);
    form = updateExpense(form, form.expenses[0].key, { amount: "1400" });
    result = toModDraft(form, "en-US", NONE);
    expect(result.ok && result.value).toMatchObject({
      status: "bought",
      estimate: 1550.5,
      expenses: [{ amount: 1400 }, { amount: 350.5 }],
    });
    // a typed value stays while the step goes back and forth
    form = chooseStatus({ ...form, estimate: "1,700" }, "planned", TODAY);
    expect(form.estimate).toBe("1,700");
    result = toModDraft(chooseStatus(form, "installed", TODAY), "en-US", NONE);
    expect(result.ok && result.value.estimate).toBe(1700);
  });

  it("an empty or zero expected cost means none; anything else that isn't an amount is a problem", () => {
    const bought = initialModForm({ mod, today: TODAY, locale: "en-US" });
    for (const typed of ["", "  ", "0"]) {
      const result = toModDraft({ ...bought, estimate: typed }, "en-US", NONE);
      expect(result.ok && result.value).toHaveProperty("estimate", undefined);
    }
    expect(toModDraft({ ...bought, estimate: " abc " }, "en-US", NONE)).toEqual({
      ok: false,
      error: { key: "modForm.errors.badEstimate", values: { typed: "abc" } },
    });
    // a negative is not an amount either, as with the budget and the expenses
    expect(toModDraft({ ...bought, estimate: "-500" }, "en-US", NONE)).toEqual({
      ok: false,
      error: { key: "modForm.errors.badEstimate", values: { typed: "-500" } },
    });
  });

  it("keeps stored photos, takes new ones, and lists removed ones for deletion", () => {
    const blob = new Blob(["x"], { type: "image/jpeg" });
    const stored = [
      { id: 7, carId: 1, modId: 3, full: blob, thumb: blob, width: 1, height: 1, createdAt: 1 },
      { id: 8, carId: 1, modId: 3, full: blob, thumb: blob, width: 1, height: 1, createdAt: 2 },
    ];
    let form = initialModForm({ mod, photos: stored, today: TODAY, locale: "en-US" });
    expect(form.photos.map((p) => p.kind)).toEqual(["stored", "stored"]);
    const draft = { full: blob, thumb: blob, width: 10, height: 5 };
    form = addPhotoDrafts(form, [draft]);
    form = removePhoto(form, form.photos[0].key);
    form = removePhoto(form, form.photos[1].key); // the new one: just dropped
    expect(photoChanges(form)).toEqual({ add: [], remove: [7] });
    form = addPhotoDrafts(form, [draft, draft]);
    expect(photoChanges(form)).toEqual({ add: [draft, draft], remove: [7] });
    expect(photoChanges(initialModForm({ today: TODAY, locale: "en-US" }))).toEqual({ add: [], remove: [] });
    expect(removePhoto(form, 999)).toBe(form); // unknown key: nothing changes
  });

  it("keeps the odometer at install only while installed, dated the install day", () => {
    const units = { day: (d: string) => d, distance: (km: number) => String(km), parseDistance: (t: string) => Number(t) || undefined };
    const context = { readings: [{ id: 1, date: "2026-01-01", km: 10_000 }], today: TODAY };
    const installed = { status: "installed" as const, dates: { installed: "2026-11-02" } };
    expect(installReadingOf(installed, "12000", context, units)).toEqual({ ok: true, value: { date: "2026-11-02", km: 12_000 } });
    expect(installReadingOf({ status: "installed", dates: {} }, "12000", context, units)).toEqual({
      ok: true,
      value: { date: TODAY, km: 12_000 },
    });
    expect(installReadingOf(installed, "", context, units)).toEqual({ ok: true, value: null });
    expect(installReadingOf({ status: "bought", dates: {} }, "12000", context, units)).toEqual({ ok: true, value: null });
    expect(installReadingOf(installed, "9000", context, units).ok).toBe(false);
  });
});
