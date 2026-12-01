// The budget form as plain data: how the typed amount becomes a monthly budget. No React and no storage here.
import { parseAmount } from "@/domain/money";
import { problem, type Problem } from "@/i18n/problem";
import { fail, ok, type Result } from "@/lib/result";

/** The monthly budget typed, or undefined for none (an empty field or zero takes the budget away). */
export function toMonthlyBudget(typed: string, locale: string): Result<number | undefined, Problem> {
  if (!typed.trim()) return ok(undefined);
  if (/[-−]/.test(typed)) return fail(problem("expenses.budget.errors.negative"));
  const amount = parseAmount(typed, locale);
  if (amount === undefined) return fail(problem("expenses.budget.errors.badAmount", { typed: typed.trim() }));
  return ok(amount === 0 ? undefined : amount);
}
