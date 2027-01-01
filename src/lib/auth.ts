import crypto from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { and, eq, gt, isNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { delegations, permissions, rolePermissions, roles, sessions, userRoles, users } from "@/db/schema";
import { resolveEffectivePermissions, type RoleKey } from "@/lib/permissions";
import {
  hashPassword,
  MIN_PASSWORD_LENGTH,
  validatePasswordPolicy,
  verifyPassword,
} from "@/lib/password";

export { hashPassword, MIN_PASSWORD_LENGTH, validatePasswordPolicy, verifyPassword };

export const SESSION_COOKIE_NAME = "abnoub_session";
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET ?? "";
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  if (process.env.NODE_ENV === "production" && !isBuildPhase && secret.trim().length === 0) {
    throw new Error("SESSION_SECRET must be configured in production runtime");
  }
  return secret;
}

export function hashSessionToken(rawToken: string): string {
  const secret = getSessionSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(rawToken)
    .digest("hex");
}

export async function getRequestMeta(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const ip = forwarded ? forwarded.split(",")[0].trim() : h.get("x-real-ip");
  const userAgent = h.get("user-agent");
  return { ip: ip ?? null, userAgent: userAgent ?? null };
}

function normalizeAllowedHost(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.includes("://")) {
    try {
      return new URL(trimmed).host.toLowerCase();
    } catch {
      return null;
    }
  }
  return trimmed.replace(/\/+$/, "").toLowerCase();
}

function extractFirstHost(headerValue: string | null): string | null {
  if (!headerValue) return null;
  for (const part of headerValue.split(",")) {
    const trimmed = part.trim().toLowerCase();
    if (trimmed) return trimmed;
  }
  return null;
}

export async function assertSameOrigin(): Promise<void> {
  const h = await headers();
  const origin = h.get("origin");
  if (!origin) return;

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    throw new Error("طلب غير موثوق المصدر");
  }
  if (!originHost) {
    throw new Error("طلب غير موثوق المصدر");
  }

  const requestHost =
    extractFirstHost(h.get("x-forwarded-host")) ?? extractFirstHost(h.get("host"));

  const allowedHosts = new Set<string>();
  if (requestHost) {
    allowedHosts.add(requestHost);
  }
  for (const envHost of [
    process.env.APP_HOST,
    process.env.VERCEL_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (envHost) {
      const normalized = normalizeAllowedHost(envHost);
      if (normalized) allowedHosts.add(normalized);
    }
  }
  if (process.env.ALLOWED_ORIGINS) {
    for (const item of process.env.ALLOWED_ORIGINS.split(",")) {
      const normalized = normalizeAllowedHost(item);
      if (normalized) allowedHosts.add(normalized);
    }
  }

  if (!allowedHosts.has(originHost)) {
    throw new Error("طلب غير موثوق المصدر");
  }
}

export function isCookieSecure(): boolean {
  return process.env.NODE_ENV === "production" && process.env.ALLOW_INSECURE_HTTP !== "true";
}

export async function createUserSession(userId: string): Promise<void> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_MS);
  const { ip, userAgent } = await getRequestMeta();

  await db.insert(sessions).values({
    userId,
    tokenHash,
    expiresAt,
    lastActivityAt: now,
    ip,
    userAgent,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isCookieSecure(),
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const tokenHash = hashSessionToken(rawToken);
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export interface AuthSession {
  sessionId: string;
  user: {
    id: string;
    username: string;
    fullName: string;
    mustChangePassword: boolean;
    isActive: boolean;
  };
  roleKeys: RoleKey[];
  roleNamesAr: string[];
  permissions: Set<string>;
  ip: string | null;
}

const loadCurrentSession = cache(async (): Promise<AuthSession | null> => {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);
  const [session] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, tokenHash));

  if (!session) return null;

  const now = new Date();
  const idleElapsed = now.getTime() - session.lastActivityAt.getTime();
  if (session.expiresAt <= now || idleElapsed > IDLE_TIMEOUT_MS) {
    await db.delete(sessions).where(eq(sessions.id, session.id));
    return null;
  }

  const [user] = await db
    .select({
      id: users.id,
      username: users.username,
      fullName: users.fullName,
      isActive: users.isActive,
      mustChangePassword: users.mustChangePassword,
    })
    .from(users)
    .where(eq(users.id, session.userId));

  if (!user || !user.isActive) {
    await db.delete(sessions).where(eq(sessions.id, session.id));
    return null;
  }

  // Throttle activity timestamp writes to once per minute
  if (idleElapsed > 60_000) {
    await db
      .update(sessions)
      .set({ lastActivityAt: now, updatedAt: now })
      .where(eq(sessions.id, session.id));
  }

  const userRoleRows = await db
    .select({
      roleId: roles.id,
      key: roles.key,
      nameAr: roles.nameAr,
    })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, user.id));

  const roleKeys = userRoleRows.map((r) => r.key as RoleKey);
  const roleNamesAr = userRoleRows.map((r) => r.nameAr);

  const rolePermRows = await db
    .select({ key: permissions.key })
    .from(userRoles)
    .innerJoin(rolePermissions, eq(userRoles.roleId, rolePermissions.roleId))
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(userRoles.userId, user.id));

  const activeDelegations = await db
    .select({
      permissionKey: delegations.permissionKey,
      startsAt: delegations.startsAt,
      endsAt: delegations.endsAt,
      revokedAt: delegations.revokedAt,
    })
    .from(delegations)
    .where(
      and(
        eq(delegations.toUserId, user.id),
        isNull(delegations.revokedAt),
        lte(delegations.startsAt, now),
        gt(delegations.endsAt, now),
      ),
    );

  const effectivePermissions = resolveEffectivePermissions({
    roleKeys,
    rolePermissionKeys: rolePermRows.map((p) => p.key),
    delegations: activeDelegations,
    now,
  });

  return {
    sessionId: session.id,
    user,
    roleKeys,
    roleNamesAr,
    permissions: effectivePermissions,
    ip: session.ip,
  };
});

export async function getCurrentSession(): Promise<AuthSession | null> {
  return loadCurrentSession();
}
