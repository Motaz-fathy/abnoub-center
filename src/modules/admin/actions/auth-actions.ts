"use server";

import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  assertSameOrigin,
  createUserSession,
  destroyCurrentSession,
  getCurrentSession,
  getRequestMeta,
  hashPassword,
  LOCKOUT_DURATION_MS,
  MAX_FAILED_ATTEMPTS,
  verifyPassword,
} from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { BusinessRuleError, createAuthorizedAction, type ActionResult } from "@/lib/action-wrapper";
import { changePasswordSchema, loginSchema } from "@/modules/admin/schemas/admin-schemas";
import { normalizeUsername } from "@/lib/username";

export async function loginAction(rawInput: unknown): Promise<ActionResult<{ mustChangePassword: boolean }>> {
  try {
    await assertSameOrigin();
    const parsed = loginSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: "يرجى إدخال اسم المستخدم وكلمة المرور" };
    }

    const { username, password } = parsed.data;
    const { ip } = await getRequestMeta();
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.username, normalizeUsername(username)));

    if (!user) {
      return { ok: false, error: "اسم المستخدم أو كلمة المرور غير صحيحة" };
    }

    if (!user.isActive) {
      return { ok: false, error: "تم إيقاف هذا الحساب — تواصل مع مدير النظام" };
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      const remainingMin = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000);
      return {
        ok: false,
        error: `تم قفل الحساب مؤقتاً بسبب تكرار المحاولات الخاطئة. حاول بعد ${remainingMin} دقيقة`,
      };
    }

    const valid = await verifyPassword(user.passwordHash, password);
    if (!valid) {
      const nextAttempts = user.failedAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
      const lockedUntil = shouldLock ? new Date(now.getTime() + LOCKOUT_DURATION_MS) : null;

      await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({
            failedAttempts: nextAttempts,
            lockedUntil,
            updatedAt: now,
          })
          .where(eq(users.id, user.id));

        await writeAuditLog(tx, {
          userId: user.id,
          action: shouldLock ? "AUTH_LOCKED" : "AUTH_FAILED",
          entityType: "User",
          entityId: user.id,
          scope: "TECHNICAL",
          after: { failedAttempts: nextAttempts, lockedUntil },
          ip,
        });
      });

      if (shouldLock) {
        return {
          ok: false,
          error: "تم قفل الحساب لمدة 15 دقيقة بعد 5 محاولات دخول غير صحيحة",
        };
      }
      return { ok: false, error: "اسم المستخدم أو كلمة المرور غير صحيحة" };
    }

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          failedAttempts: 0,
          lockedUntil: null,
          updatedAt: now,
        })
        .where(eq(users.id, user.id));

      await writeAuditLog(tx, {
        userId: user.id,
        action: "AUTH_LOGIN",
        entityType: "User",
        entityId: user.id,
        scope: "TECHNICAL",
        ip,
      });
    });

    await createUserSession(user.id);
    return { ok: true, data: { mustChangePassword: user.mustChangePassword } };
  } catch (err) {
    console.error("[loginAction Error]", err);
    return { ok: false, error: "تعذر تسجيل الدخول حالياً" };
  }
}

export async function logoutAction(): Promise<void> {
  try {
    const session = await getCurrentSession();
    if (session) {
      const { ip } = await getRequestMeta();
      await db.transaction(async (tx) => {
        await writeAuditLog(tx, {
          userId: session.user.id,
          action: "AUTH_LOGOUT",
          entityType: "User",
          entityId: session.user.id,
          scope: "TECHNICAL",
          ip,
        });
      });
    }
    await destroyCurrentSession();
  } catch (err) {
    console.error("[logoutAction Error]", err);
  }
  redirect("/login");
}

export const changePasswordAction = createAuthorizedAction({
  allowDuringPasswordChange: true,
  schema: changePasswordSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [user] = await tx.select().from(users).where(eq(users.id, session.user.id));
    if (!user) throw new BusinessRuleError("الحساب غير موجود");

    const valid = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!valid) {
      throw new BusinessRuleError("كلمة المرور الحالية غير صحيحة");
    }

    if (input.currentPassword === input.newPassword) {
      throw new BusinessRuleError("يجب أن تختلف كلمة المرور الجديدة عن الحالية");
    }

    const newHash = await hashPassword(input.newPassword);
    await tx
      .update(users)
      .set({
        passwordHash: newHash,
        mustChangePassword: false,
        version: sql`${users.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    await audit({
      action: "USER_PASSWORD_CHANGED",
      entityType: "User",
      entityId: user.id,
      scope: "TECHNICAL",
    });
  },
});
