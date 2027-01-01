"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import {
  delegations,
  permissions,
  rolePermissions,
  roles,
  settings,
  userRoles,
  users,
} from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { BusinessRuleError, createAuthorizedAction } from "@/lib/action-wrapper";
import { assertNotSelfRoleChange, isPermissionAllowedForRole } from "@/lib/permissions";
import {
  assignRolesSchema,
  createDelegationSchema,
  createUserSchema,
  resetUserPasswordSchema,
  revokeDelegationSchema,
  toggleRolePermissionSchema,
  toggleUserActiveSchema,
  updateSettingSchema,
  updateUserSchema,
} from "@/modules/admin/schemas/admin-schemas";
import { z } from "zod";

export const createUserAction = createAuthorizedAction({
  permission: "users.account.manage",
  schema: createUserSchema,
  handler: async ({ input, session, tx, audit }) => {
    const normalizedUsername = input.username.toLowerCase();
    const [existing] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, normalizedUsername));
    if (existing) {
      throw new BusinessRuleError("اسم المستخدم مسجّل بالفعل");
    }

    const passwordHash = await hashPassword(input.password);
    const [created] = await tx
      .insert(users)
      .values({
        username: normalizedUsername,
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

    const updated = await tx
      .update(users)
      .set({
        fullName: input.fullName,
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
      before: { fullName: before.fullName },
      after: { fullName: input.fullName },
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

    await tx
      .update(users)
      .set({
        isActive: input.isActive,
        deactivationReason: input.isActive ? null : input.reason,
        updatedAt: new Date(),
      })
      .where(eq(users.id, input.userId));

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
    await tx
      .update(users)
      .set({
        passwordHash: newHash,
        mustChangePassword: true,
        failedAttempts: 0,
        lockedUntil: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, input.userId));

    await audit({
      action: "USER_PASSWORD_RESET",
      entityType: "User",
      entityId: input.userId,
      scope: "TECHNICAL",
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
