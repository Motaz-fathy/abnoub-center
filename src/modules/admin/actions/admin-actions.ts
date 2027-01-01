"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import {
  delegations,
  permissions,
  rolePermissions,
  roles,
  sessions,
  settings,
  userRoles,
  users,
} from "@/db/schema";
import type { DbTransaction } from "@/db";
import { hashPassword } from "@/lib/auth";
import { BusinessRuleError, createAuthorizedAction } from "@/lib/action-wrapper";
import { assertNotSelfRoleChange, isPermissionAllowedForRole } from "@/lib/permissions";
import {
  assignRolesSchema,
  createDelegationSchema,
  createUserSchema,
  deleteUserSchema,
  resetUserPasswordSchema,
  revokeDelegationSchema,
  toggleRolePermissionSchema,
  toggleUserActiveSchema,
  updateSettingSchema,
  updateUserSchema,
} from "@/modules/admin/schemas/admin-schemas";
import { z } from "zod";

function isForeignKeyViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23503" || e?.cause?.code === "23503";
}

/** Number of other active ADMIN accounts (used to protect the last administrator). */
async function countOtherActiveAdmins(tx: DbTransaction, excludeUserId: string): Promise<number> {
  const rows = await tx
    .select({ id: users.id })
    .from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(and(eq(roles.key, "ADMIN"), eq(users.isActive, true), sql`${users.id} <> ${excludeUserId}`));
  return new Set(rows.map((r) => r.id)).size;
}

async function isAdminUser(tx: DbTransaction, userId: string): Promise<boolean> {
  const rows = await tx
    .select({ id: roles.id })
    .from(userRoles)
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(and(eq(userRoles.userId, userId), eq(roles.key, "ADMIN")));
  return rows.length > 0;
}

export const createUserAction = createAuthorizedAction({
  permission: "users.account.manage",
  schema: createUserSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [existing] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, input.username));
    if (existing) {
      throw new BusinessRuleError("اسم المستخدم مسجّل بالفعل");
    }

    const passwordHash = await hashPassword(input.password);
    const [created] = await tx
      .insert(users)
      .values({
        username: input.username,
        fullName: input.fullName,
        passwordHash,
        isActive: true,
        mustChangePassword: true,
        createdById: session.user.id,
      })
      .returning({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
      });

    for (const roleId of input.roleIds) {
      await tx.insert(userRoles).values({
        userId: created.id,
        roleId,
        createdById: session.user.id,
      });
    }

    await audit({
      action: "USER_CREATED",
      entityType: "User",
      entityId: created.id,
      scope: "TECHNICAL",
      after: { username: created.username, fullName: created.fullName, roleIds: input.roleIds },
    });

    revalidatePath("/admin/users");
    return created;
  },
});

export const updateUserAction = createAuthorizedAction({
  permission: "users.account.manage",
  schema: updateUserSchema,
  handler: async ({ input, tx, audit }) => {
    const [before] = await tx.select().from(users).where(eq(users.id, input.userId));
    if (!before) throw new BusinessRuleError("المستخدم غير موجود");

    if (input.username !== before.username) {
      const [taken] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, input.username));
      if (taken) throw new BusinessRuleError("اسم المستخدم مسجّل بالفعل");
    }

    const updated = await tx
      .update(users)
      .set({
        fullName: input.fullName,
        username: input.username,
        version: sql`${users.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, input.userId), eq(users.version, input.version)))
      .returning({ id: users.id, fullName: users.fullName });

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await audit({
      action: "USER_UPDATED",
      entityType: "User",
      entityId: input.userId,
      scope: "TECHNICAL",
      before: { fullName: before.fullName, username: before.username },
      after: { fullName: input.fullName, username: input.username },
    });

    revalidatePath("/admin/users");
  },
});

export const assignRolesAction = createAuthorizedAction({
  permission: "roles.assignment.manage",
  schema: assignRolesSchema,
  handler: async ({ input, session, tx, audit }) => {
    assertNotSelfRoleChange(session.user.id, input.userId);

    const [target] = await tx.select().from(users).where(eq(users.id, input.userId));
    if (!target) throw new BusinessRuleError("المستخدم غير موجود");

    const currentRoles = await tx
      .select({ roleId: userRoles.roleId, key: roles.key })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, input.userId));

    await tx.delete(userRoles).where(eq(userRoles.userId, input.userId));
    for (const roleId of input.roleIds) {
      await tx.insert(userRoles).values({
        userId: input.userId,
        roleId,
        createdById: session.user.id,
      });
    }

    await audit({
      action: "USER_ROLES_CHANGED",
      entityType: "User",
      entityId: input.userId,
      scope: "TECHNICAL",
      before: { roleIds: currentRoles.map((r) => r.roleId), roleKeys: currentRoles.map((r) => r.key) },
      after: { roleIds: input.roleIds },
    });

    revalidatePath("/admin/users");
  },
});

export const toggleUserActiveAction = createAuthorizedAction({
  permission: "users.account.manage",
  schema: toggleUserActiveSchema,
  handler: async ({ input, session, tx, audit }) => {
    if (input.userId === session.user.id && !input.isActive) {
      throw new BusinessRuleError("لا يمكنك إيقاف حسابك الشخصي");
    }

    const [before] = await tx.select().from(users).where(eq(users.id, input.userId));
    if (!before) throw new BusinessRuleError("المستخدم غير موجود");

    if (!input.isActive && (await isAdminUser(tx, input.userId))) {
      if ((await countOtherActiveAdmins(tx, input.userId)) === 0) {
        throw new BusinessRuleError("لا يمكن إيقاف آخر مسؤول نشط في النظام");
      }
    }

    await tx
      .update(users)
      .set({
        isActive: input.isActive,
        deactivationReason: input.isActive ? null : input.reason,
        updatedAt: new Date(),
      })
      .where(eq(users.id, input.userId));

    if (!input.isActive) {
      await tx.delete(sessions).where(eq(sessions.userId, input.userId));
    }

    await audit({
      action: input.isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
      entityType: "User",
      entityId: input.userId,
      scope: "TECHNICAL",
      before: { isActive: before.isActive },
      after: { isActive: input.isActive, reason: input.reason },
    });

    revalidatePath("/admin/users");
  },
});

export const unlockUserAction = createAuthorizedAction({
  permission: "users.account.manage",
  schema: z.object({ userId: z.string().uuid() }),
  handler: async ({ input, tx, audit }) => {
    await tx
      .update(users)
      .set({ failedAttempts: 0, lockedUntil: null, updatedAt: new Date() })
      .where(eq(users.id, input.userId));

    await audit({
      action: "USER_UNLOCKED",
      entityType: "User",
      entityId: input.userId,
      scope: "TECHNICAL",
    });

    revalidatePath("/admin/users");
  },
});

export const resetUserPasswordAction = createAuthorizedAction({
  permission: "users.account.manage",
  schema: resetUserPasswordSchema,
  handler: async ({ input, tx, audit }) => {
    const newHash = await hashPassword(input.newPassword);
    const reset = await tx
      .update(users)
      .set({
        passwordHash: newHash,
        mustChangePassword: true,
        failedAttempts: 0,
        lockedUntil: null,
        version: sql`${users.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, input.userId))
      .returning({ id: users.id });
    if (reset.length === 0) throw new BusinessRuleError("المستخدم غير موجود");

    // Force re-login everywhere with the new credentials
    await tx.delete(sessions).where(eq(sessions.userId, input.userId));

    await audit({
      action: "USER_PASSWORD_RESET",
      entityType: "User",
      entityId: input.userId,
      scope: "TECHNICAL",
    });

    revalidatePath("/admin/users");
  },
});

export const deleteUserAction = createAuthorizedAction({
  permission: "users.account.manage",
  schema: deleteUserSchema,
  handler: async ({ input, session, tx, audit }) => {
    if (input.userId === session.user.id) {
      throw new BusinessRuleError("لا يمكنك حذف حسابك الشخصي");
    }
    const [target] = await tx.select().from(users).where(eq(users.id, input.userId));
    if (!target) throw new BusinessRuleError("المستخدم غير موجود");

    if (await isAdminUser(tx, input.userId)) {
      if ((await countOtherActiveAdmins(tx, input.userId)) === 0) {
        throw new BusinessRuleError("لا يمكن حذف آخر مسؤول نشط في النظام");
      }
    }

    // Hard delete only succeeds for accounts with no history; the savepoint keeps the outer tx usable.
    try {
      await tx.transaction(async (sp) => {
        await sp.delete(users).where(eq(users.id, input.userId));
      });
    } catch (err) {
      if (isForeignKeyViolation(err)) {
        throw new BusinessRuleError(
          "لهذا الحساب سجل عمليات ولا يمكن حذفه حفاظاً على سجل التدقيق — استخدم «إيقاف» بدلاً من الحذف",
        );
      }
      throw err;
    }

    await audit({
      action: "USER_DELETED",
      entityType: "User",
      entityId: input.userId,
      scope: "TECHNICAL",
      before: { username: target.username, fullName: target.fullName },
      after: { reason: input.reason },
    });

    revalidatePath("/admin/users");
  },
});

export const toggleRolePermissionAction = createAuthorizedAction({
  permission: "roles.assignment.manage",
  schema: toggleRolePermissionSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [role] = await tx.select().from(roles).where(eq(roles.id, input.roleId));
    const [perm] = await tx.select().from(permissions).where(eq(permissions.id, input.permissionId));
    if (!role || !perm) throw new BusinessRuleError("الدور أو الصلاحية غير موجودة");

    if (input.enabled && !isPermissionAllowedForRole(role.key, perm.key)) {
      throw new BusinessRuleError(
        "لا يجوز منح هذه الصلاحية لهذا الدور طبقاً لقواعد الفصل المالي والرقابي",
      );
    }

    if (input.enabled) {
      await tx
        .insert(rolePermissions)
        .values({
          roleId: input.roleId,
          permissionId: input.permissionId,
          createdById: session.user.id,
        })
        .onConflictDoNothing();
    } else {
      await tx
        .delete(rolePermissions)
        .where(
          and(
            eq(rolePermissions.roleId, input.roleId),
            eq(rolePermissions.permissionId, input.permissionId),
          ),
        );
    }

    await audit({
      action: input.enabled ? "ROLE_PERMISSION_GRANTED" : "ROLE_PERMISSION_REVOKED",
      entityType: "Role",
      entityId: role.id,
      scope: "TECHNICAL",
      after: { roleKey: role.key, permissionKey: perm.key, enabled: input.enabled },
    });

    revalidatePath("/admin/roles");
  },
});

export const createDelegationAction = createAuthorizedAction({
  permission: "delegations.approval.manage",
  schema: createDelegationSchema,
  handler: async ({ input, session, tx, audit }) => {
    if (input.toUserId === session.user.id) {
      throw new BusinessRuleError("لا يجوز تفويض نفسك");
    }
    if (!session.permissions.has(input.permissionKey)) {
      throw new BusinessRuleError("لا يمكنك تفويض صلاحية لا تملكها");
    }

    const [created] = await tx
      .insert(delegations)
      .values({
        fromUserId: session.user.id,
        toUserId: input.toUserId,
        permissionKey: input.permissionKey,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        reason: input.reason,
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "DELEGATION_CREATED",
      entityType: "Delegation",
      entityId: created.id,
      scope: "TECHNICAL",
      after: {
        toUserId: input.toUserId,
        permissionKey: input.permissionKey,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        reason: input.reason,
      },
    });

    revalidatePath("/admin/delegations");
    return created;
  },
});

export const revokeDelegationAction = createAuthorizedAction({
  permission: "delegations.approval.manage",
  schema: revokeDelegationSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [before] = await tx
      .select()
      .from(delegations)
      .where(eq(delegations.id, input.delegationId));
    if (!before) throw new BusinessRuleError("التفويض غير موجود");
    if (before.revokedAt) throw new BusinessRuleError("التفويض ملغى بالفعل");

    await tx
      .update(delegations)
      .set({
        revokedAt: new Date(),
        revokedById: session.user.id,
        updatedAt: new Date(),
      })
      .where(eq(delegations.id, input.delegationId));

    await audit({
      action: "DELEGATION_REVOKED",
      entityType: "Delegation",
      entityId: input.delegationId,
      scope: "TECHNICAL",
      before: { revokedAt: null },
      after: { revokedAt: new Date().toISOString() },
    });

    revalidatePath("/admin/delegations");
  },
});

export const updateSettingAction = createAuthorizedAction({
  permission: "settings.system.manage",
  schema: updateSettingSchema,
  handler: async ({ input, tx, audit }) => {
    const [before] = await tx.select().from(settings).where(eq(settings.key, input.key));
    if (!before) throw new BusinessRuleError("الإعداد غير موجود");

    let parsedValue: unknown = input.value;
    try {
      parsedValue = JSON.parse(input.value);
    } catch {
      parsedValue = input.value;
    }

    await tx
      .update(settings)
      .set({ value: parsedValue, updatedAt: new Date() })
      .where(eq(settings.key, input.key));

    await audit({
      action: "SETTING_UPDATED",
      entityType: "Setting",
      entityId: before.id,
      scope: "TECHNICAL",
      before: { key: input.key, value: before.value },
      after: { key: input.key, value: parsedValue },
    });

    revalidatePath("/admin/settings");
  },
});
