import { describe, expect, it } from "vitest";
import { normalizeArabic } from "@/lib/arabic";

describe("Arabic search normalization", () => {
  it("normalizes hamza forms, taa marbuta, alef maqsura, and diacritics", () => {
    expect(normalizeArabic("أَحْمَد إِبْرَاهِيم")).toBe("احمد ابراهيم");
    expect(normalizeArabic("مدرسة الكاراتيه")).toBe("مدرسه الكاراتيه");
    expect(normalizeArabic("مُصْطَفَى عيسى")).toBe("مصطفي عيسي");
    expect(normalizeArabic("آمال")).toBe("امال");
  });
});
