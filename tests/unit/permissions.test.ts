import { describe, expect, it } from "vitest";
import {
  assertNotSelfApproval,
  assertNotSelfRoleChange,
  DEFAULT_ROLE_PERMISSIONS,
  isPermissionAllowedForRole,
  resolveEffectivePermissions,
} from "@/lib/permissions";

describe("RBAC permissions & invariants", () => {
  it("blocks ADMIN from all financial permissions even if injected", () => {
    const perms = resolveEffectivePermissions({
      roleKeys: ["ADMIN"],
      rolePermissionKeys: [
        ...DEFAULT_ROLE_PERMISSIONS.ADMIN,
        "finance.voucher.approve_final",
        "finance.receipt.view",
      ],
      delegations: [],
    });

    expect(perms.has("users.account.manage")).toBe(true);
    expect(perms.has("audit.log.view_technical")).toBe(true);
    expect(perms.has("finance.voucher.approve_final")).toBe(false);
    expect(perms.has("finance.receipt.view")).toBe(false);
    expect(isPermissionAllowedForRole("ADMIN", "finance.receipt.view")).toBe(false);
  });

  it("keeps AUDITOR strictly read-only", () => {
    const perms = resolveEffectivePermissions({
      roleKeys: ["AUDITOR"],
      rolePermissionKeys: [
        ...DEFAULT_ROLE_PERMISSIONS.AUDITOR,
        "users.account.manage",
        "finance.voucher.pay",
      ],
      delegations: [],
    });

    expect(perms.has("audit.log.view_all")).toBe(true);
    expect(perms.has("finance.receipt.view")).toBe(true);
    expect(perms.has("users.account.manage")).toBe(false);
    expect(perms.has("finance.voucher.pay")).toBe(false);
    expect(isPermissionAllowedForRole("AUDITOR", "users.account.manage")).toBe(false);
    expect(isPermissionAllowedForRole("AUDITOR", "finance.receipt.view")).toBe(true);
  });

  it("applies active delegations and ignores expired or revoked ones", () => {
    const now = new Date("2026-10-15T12:00:00Z");
    const perms = resolveEffectivePermissions({
      roleKeys: ["VICE_CHAIRMAN"],
      rolePermissionKeys: [...DEFAULT_ROLE_PERMISSIONS.VICE_CHAIRMAN],
      delegations: [
        {
          permissionKey: "finance.voucher.approve_final",
          startsAt: new Date("2026-10-10T00:00:00Z"),
          endsAt: new Date("2026-10-20T00:00:00Z"),
          revokedAt: null,
        },
        {
          permissionKey: "finance.year.close",
          startsAt: new Date("2026-10-01T00:00:00Z"),
          endsAt: new Date("2026-10-05T00:00:00Z"), // expired
          revokedAt: null,
        },
        {
          permissionKey: "members.member.approve",
          startsAt: new Date("2026-10-10T00:00:00Z"),
          endsAt: new Date("2026-10-20T00:00:00Z"),
          revokedAt: new Date("2026-10-12T00:00:00Z"), // revoked
        },
      ],
      now,
    });

    expect(perms.has("finance.voucher.approve_final")).toBe(true);
    expect(perms.has("finance.year.close")).toBe(false);
    expect(perms.has("members.member.approve")).toBe(false);
  });

  it("forbids self-approval and self-role-change", () => {
    expect(() => assertNotSelfApproval("u1", "u1")).toThrow();
    expect(() => assertNotSelfApproval("u1", "u2")).not.toThrow();
    expect(() => assertNotSelfRoleChange("u1", "u1")).toThrow();
    expect(() => assertNotSelfRoleChange("u1", "u2")).not.toThrow();
  });
});
