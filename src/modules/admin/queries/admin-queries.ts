import { and, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  auditLogs,
  delegations,
  fiscalYears,
  permissions,
  rolePermissions,
  roles,
  settings,
  userRoles,
  users,
} from "@/db/schema";
import type { AuthSession } from "@/lib/auth";

export async function listUsersQuery(params: {
  search?: string;
  status?: "all" | "active" | "inactive";
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 15));
  const offset = (page - 1) * pageSize;

  const conditions = [];
  if (params.search && params.search.trim()) {
    const q = `%${params.search.trim()}%`;
    conditions.push(or(ilike(users.username, q), ilike(users.fullName, q)));
  }
  if (params.status === "active") {
    conditions.push(eq(users.isActive, true));
  } else if (params.status === "inactive") {
    conditions.push(eq(users.isActive, false));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(users)
    .where(whereClause);

  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      fullName: users.fullName,
      isActive: users.isActive,
      deactivationReason: users.deactivationReason,
      failedAttempts: users.failedAttempts,
      lockedUntil: users.lockedUntil,
      mustChangePassword: users.mustChangePassword,
      version: users.version,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(whereClause)
    .orderBy(desc(users.createdAt))
    .limit(pageSize)
    .offset(offset);

  const userIds = rows.map((r) => r.id);
  const roleMap = new Map<string, { id: string; key: string; nameAr: string }[]>();

  if (userIds.length > 0) {
    const urRows = await db
      .select({
        userId: userRoles.userId,
        roleId: roles.id,
        key: roles.key,
        nameAr: roles.nameAr,
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(inArray(userRoles.userId, userIds));

    for (const r of urRows) {
      const list = roleMap.get(r.userId) ?? [];
      list.push({ id: r.roleId, key: r.key, nameAr: r.nameAr });
      roleMap.set(r.userId, list);
    }
  }

  return {
    total,
    page,
    pageSize,
    items: rows.map((u) => ({
      ...u,
      roles: roleMap.get(u.id) ?? [],
    })),
  };
}

export async function listRolesWithPermissionsQuery() {
  const allRoles = await db.select().from(roles).orderBy(roles.category, roles.nameAr);
  const allPerms = await db.select().from(permissions).orderBy(permissions.module, permissions.key);
  const rpRows = await db.select().from(rolePermissions);

  return {
    roles: allRoles,
    permissions: allPerms,
    rolePermissionPairs: rpRows.map((rp) => `${rp.roleId}:${rp.permissionId}`),
  };
}

export async function listDelegationsQuery() {
  const rows = await db
    .select({
      id: delegations.id,
      fromUserId: delegations.fromUserId,
      toUserId: delegations.toUserId,
      permissionKey: delegations.permissionKey,
      startsAt: delegations.startsAt,
      endsAt: delegations.endsAt,
      reason: delegations.reason,
      revokedAt: delegations.revokedAt,
      createdAt: delegations.createdAt,
    })
    .from(delegations)
    .orderBy(desc(delegations.createdAt));

  const userRows = await db
    .select({ id: users.id, fullName: users.fullName, username: users.username })
    .from(users)
    .where(eq(users.isActive, true));
  const userNameMap = new Map(userRows.map((u) => [u.id, u.fullName]));

  return {
    items: rows.map((d) => ({
      ...d,
      fromUserName: userNameMap.get(d.fromUserId) ?? "—",
      toUserName: userNameMap.get(d.toUserId) ?? "—",
    })),
    activeUsers: userRows,
  };
}

export async function listSettingsAndFiscalYearsQuery() {
  const settingRows = await db.select().from(settings).orderBy(settings.key);
  const fyRows = await db.select().from(fiscalYears).orderBy(desc(fiscalYears.startsAt));
  return { settings: settingRows, fiscalYears: fyRows };
}

export async function listAuditLogsQuery(
  session: AuthSession,
  params: {
    action?: string;
    entityType?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  },
) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 20));
  const offset = (page - 1) * pageSize;

  const conditions = [];

  if (session.permissions.has("audit.log.view_all")) {
    // Full audit visibility
  } else if (session.permissions.has("audit.log.view_department")) {
    conditions.push(inArray(auditLogs.scope, ["MEMBERS", "WAREHOUSE", "ARCHIVE", "WORK"]));
  } else if (session.permissions.has("audit.log.view_technical")) {
    conditions.push(eq(auditLogs.scope, "TECHNICAL"));
  } else {
    return { total: 0, page, pageSize, items: [] };
  }

  if (params.action?.trim()) {
    conditions.push(ilike(auditLogs.action, `%${params.action.trim()}%`));
  }
  if (params.entityType?.trim()) {
    conditions.push(ilike(auditLogs.entityType, `%${params.entityType.trim()}%`));
  }
  if (params.from) {
    conditions.push(gte(auditLogs.at, new Date(params.from)));
  }
  if (params.to) {
    const endDate = new Date(params.to);
    endDate.setUTCHours(23, 59, 59, 999);
    conditions.push(lte(auditLogs.at, endDate));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(auditLogs)
    .where(whereClause);

  const rows = await db
    .select({
      id: auditLogs.id,
      userId: auditLogs.userId,
      userName: users.fullName,
      username: users.username,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      scope: auditLogs.scope,
      before: auditLogs.before,
      after: auditLogs.after,
      ip: auditLogs.ip,
      at: auditLogs.at,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.userId, users.id))
    .where(whereClause)
    .orderBy(desc(auditLogs.at))
    .limit(pageSize)
    .offset(offset);

  return { total, page, pageSize, items: rows };
}
