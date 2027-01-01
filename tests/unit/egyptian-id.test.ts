import { describe, expect, it } from "vitest";
import { maskNationalId, parseEgyptianNationalId } from "@/lib/egyptian-id";
import { addMoney, formatEgp, isPositiveMoney, toMoneyString } from "@/lib/money";

describe("Egyptian National ID parser & masking", () => {
  const fixedNow = new Date("2027-01-01T10:00:00Z");

  it("parses century 2 (1900s) male ID correctly", () => {
    const res = parseEgyptianNationalId("29505152500131", fixedNow);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.birthDate).toBe("1995-05-15");
      expect(res.data.gender).toBe("MALE");
      expect(res.data.ageYears).toBe(31);
    }
  });

  it("parses century 3 (2000s) female minor ID correctly", () => {
    const res = parseEgyptianNationalId("31503102500224", fixedNow);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.birthDate).toBe("2015-03-10");
      expect(res.data.gender).toBe("FEMALE");
      expect(res.data.ageYears).toBe(11);
    }
  });

  it("rejects invalid calendar dates (e.g., Feb 30) and invalid length/century", () => {
    expect(parseEgyptianNationalId("31502302500112", fixedNow).ok).toBe(false);
    expect(parseEgyptianNationalId("19505152500131", fixedNow).ok).toBe(false);
    expect(parseEgyptianNationalId("2950515", fixedNow).ok).toBe(false);
  });

  it("masks national ID properly", () => {
    expect(maskNationalId("29505152500131")).toBe("29505••••••••1");
    expect(maskNationalId(null)).toBe("—");
  });
});

describe("Decimal money utilities", () => {
  it("computes exact decimal sums without floating point drift", () => {
    expect(addMoney("0.1", "0.2")).toBe("0.30");
    expect(toMoneyString("150")).toBe("150.00");
    expect(isPositiveMoney("0")).toBe(false);
    expect(isPositiveMoney("150.50")).toBe(true);
    expect(formatEgp("1250.5")).toBe("1,250.50 ج.م");
  });
});
