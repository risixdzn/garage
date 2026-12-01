import { describe, expect, it } from "vitest";
import { toMonthlyBudget } from "./budget-form";

describe("the budget form", () => {
  it("reads an amount the way the language writes it, and takes the budget away when empty or zero", () => {
    expect(toMonthlyBudget("2.500,50", "pt-BR")).toEqual({ ok: true, value: 2500.5 });
    expect(toMonthlyBudget("2,500.50", "en-US")).toEqual({ ok: true, value: 2500.5 });
    expect(toMonthlyBudget("  ", "pt-BR")).toEqual({ ok: true, value: undefined });
    expect(toMonthlyBudget("0", "pt-BR")).toEqual({ ok: true, value: undefined });
  });

  it("says what it could not read", () => {
    expect(toMonthlyBudget("muito", "pt-BR")).toEqual({
      ok: false,
      error: { key: "expenses.budget.errors.badAmount", values: { typed: "muito" } },
    });
    expect(toMonthlyBudget("-100", "pt-BR")).toEqual({ ok: false, error: { key: "expenses.budget.errors.negative" } });
    expect(toMonthlyBudget("R$ -100", "pt-BR")).toEqual({ ok: false, error: { key: "expenses.budget.errors.negative" } });
  });
});
