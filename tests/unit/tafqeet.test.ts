import { describe, expect, it } from "vitest";
import { tafqeetEgp } from "@/lib/tafqeet";

describe("Arabic tafqeet for EGP amounts", () => {
  it("formats whole pounds and piastres accurately", () => {
    expect(tafqeetEgp("150.00")).toContain("مائة وخمسون");
    expect(tafqeetEgp("150.00")).toContain("فقط");
    expect(tafqeetEgp("150.00")).toContain("لا غير");
    expect(tafqeetEgp("1250.50")).toContain("ألف");
    expect(tafqeetEgp("1250.50")).toContain("خمسون قرشاً");
    expect(tafqeetEgp("1250000.00")).toContain("مليون");
  });
});
