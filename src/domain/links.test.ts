import { describe, expect, it } from "vitest";
import { hostOf, normalizeUrl } from "./links";

describe("links", () => {
  it("normalizes addresses", () => {
    expect(normalizeUrl(" ebay.com/itm/123 ")).toBe("https://ebay.com/itm/123");
    expect(normalizeUrl("http://x.com/a?b=1")).toBe("http://x.com/a?b=1");
    expect(normalizeUrl("")).toBe("");
    expect(normalizeUrl("javascript:alert(1)")).toBe("");
    expect(normalizeUrl("not a link")).toBe("");
    expect(hostOf("https://www.ebay.com/itm/1")).toBe("ebay.com");
  });
});
