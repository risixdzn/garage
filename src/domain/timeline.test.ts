import { describe, expect, it } from "vitest";
import { moveTo, nextStatus, prune, reached } from "./timeline";

describe("timeline", () => {
  it("stamps the step a mod moves to and keeps earlier dates", () => {
    expect(moveTo({ planned: "2026-01-01" }, "bought", "2026-02-02")).toEqual({ planned: "2026-01-01", bought: "2026-02-02" });
    expect(moveTo({}, "installed", "2026-03-03")).toEqual({ installed: "2026-03-03" });
    expect(moveTo({ bought: "2026-02-02" }, "bought", "2026-09-09")).toEqual({ bought: "2026-02-02" });
  });
  it("drops the dates of steps that are no longer reached", () => {
    const full = { planned: "2026-01-01", bought: "2026-02-02", installed: "2026-03-03" };
    expect(moveTo(full, "planned", "2026-04-04")).toEqual({ planned: "2026-01-01" });
    expect(prune(full, "bought")).toEqual({ planned: "2026-01-01", bought: "2026-02-02" });
  });
  it("knows which steps are reached", () => {
    expect(reached("planned", "bought")).toBe(true);
    expect(reached("bought", "bought")).toBe(true);
    expect(reached("installed", "bought")).toBe(false);
  });
  it("knows the next step", () => {
    expect(nextStatus("planned")).toBe("bought");
    expect(nextStatus("bought")).toBe("installed");
    expect(nextStatus("installed")).toBeUndefined();
  });
});
