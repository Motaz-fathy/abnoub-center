import { describe, expect, it } from "vitest";
import { normalizeUsername, validateUsername } from "@/lib/username";
import { hashPassword, validatePasswordPolicy, verifyPassword } from "@/lib/password";

describe("Arabic usernames", () => {
  it("normalizes alef/yaa variants, diacritics, tatweel and digits", () => {
    expect(normalizeUsername("أحمد")).toBe(normalizeUsername("احمد"));
    expect(normalizeUsername("أَحْمَد")).toBe("احمد");
    expect(normalizeUsername("مــحمد")).toBe("محمد");
    expect(normalizeUsername("موسى")).toBe("موسي");
    expect(normalizeUsername("مدير٢")).toBe("مدير2");
    expect(normalizeUsername("  Admin ")).toBe("admin");
  });

  it("accepts Arabic/English/digits/._- and rejects spaces, symbols and short names", () => {
    expect(validateUsername("محمد_أحمد")).toBeNull();
    expect(validateUsername("chairman")).toBeNull();
    expect(validateUsername("مدير٢")).toBeNull();
    expect(validateUsername("ab")).not.toBeNull();
    expect(validateUsername("اسم فيه مسافة")).not.toBeNull();
    expect(validateUsername("bad@name")).not.toBeNull();
  });
});

describe("Arabic passwords", () => {
  it("counts real characters and accepts Arabic passwords of 10+ characters", () => {
    expect(validatePasswordPolicy("كلمةالمرور1")).toBeNull();
    expect(validatePasswordPolicy("قصيرة")).not.toBeNull();
    expect(validatePasswordPolicy("DemoPass2026!")).toBeNull();
    expect(validatePasswordPolicy("x".repeat(129))).not.toBeNull();
  });

  it("hashes and verifies Arabic passwords (NFC-normalized)", async () => {
    const hash = await hashPassword("كلمةالمرور1٢٣");
    expect(await verifyPassword(hash, "كلمةالمرور1٢٣")).toBe(true);
    expect(await verifyPassword(hash, "كلمةالمرور1٢٤")).toBe(false);
  });
});
