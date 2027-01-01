import { describe, expect, it } from "vitest";
import { hashPassword, validatePasswordPolicy, verifyPassword } from "@/lib/password";

describe("auth utilities", () => {
  it("hashes and verifies passwords with Argon2id", async () => {
    const hash = await hashPassword("StrongPass2026!");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hash, "StrongPass2026!")).toBe(true);
    expect(await verifyPassword(hash, "WrongPassword1!")).toBe(false);
  });

  it("enforces minimum 10 character password policy", () => {
    expect(validatePasswordPolicy("short123")).not.toBeNull();
    expect(validatePasswordPolicy("123456789")).not.toBeNull();
    expect(validatePasswordPolicy("1234567890")).toBeNull();
  });
});
