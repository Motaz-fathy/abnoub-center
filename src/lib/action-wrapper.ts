import { z } from "zod";
import { db, type DbTransaction } from "@/db";
import { assertSameOrigin, getCurrentSession, getRequestMeta, type AuthSession } from "@/lib/auth";
import { writeAuditLog, type AuditEntry } from "@/lib/audit";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export class BusinessRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BusinessRuleError";
  }
}

interface ActionOptions<TSchema extends z.ZodTypeAny, TResult> {
  permission?: string;
  allowDuringPasswordChange?: boolean;
  schema: TSchema;
  handler: (ctx: {
    input: z.infer<TSchema>;
    session: AuthSession;
    tx: DbTransaction;
    ip: string | null;
    audit: (entry: Omit<AuditEntry, "userId" | "ip">) => Promise<void>;
  }) => Promise<TResult>;
}

/**
 * Standard Server Action wrapper enforcing the exact §7 execution pipeline:
 * 1. Origin/CSRF check
 * 2. Authenticate
 * 3. Authorize
 * 4. Validate with Zod
 * 5. Transactional state-transition + DB write + AuditLog
 * 6. Typed Arabic result (never leaks stack traces)
 */
export function createAuthorizedAction<TSchema extends z.ZodTypeAny, TResult>(
  options: ActionOptions<TSchema, TResult>,
) {
  return async (rawInput: unknown): Promise<ActionResult<TResult>> => {
    try {
      await assertSameOrigin();

      const session = await getCurrentSession();
      if (!session) {
        return { ok: false, error: "انتهت جلستك أو لم تسجّل الدخول — يرجى تسجيل الدخول" };
      }

      if (session.user.mustChangePassword && !options.allowDuringPasswordChange) {
        return { ok: false, error: "يجب تغيير كلمة المرور أولاً قبل متابعة العمل" };
      }

      if (options.permission && !session.permissions.has(options.permission)) {
        return { ok: false, error: "ليس لديك صلاحية لتنفيذ هذا الإجراء" };
      }

      const parsed = options.schema.safeParse(rawInput);
      if (!parsed.success) {
        const flattened = parsed.error.flatten().fieldErrors;
        const fieldErrors: Record<string, string[]> = {};
        for (const [k, v] of Object.entries(flattened)) {
          if (Array.isArray(v)) fieldErrors[k] = v;
        }
        return {
          ok: false,
          error: "يرجى مراجعة البيانات المدخلة",
          fieldErrors,
        };
      }

      const { ip } = await getRequestMeta();

      const data = await db.transaction(async (tx) => {
        return options.handler({
          input: parsed.data,
          session,
          tx,
          ip,
          audit: (entry) =>
            writeAuditLog(tx, {
              ...entry,
              userId: session.user.id,
              ip,
            }),
        });
      });

      return { ok: true, data };
    } catch (err) {
      if (err instanceof BusinessRuleError) {
        return { ok: false, error: err.message };
      }
      if (err instanceof Error && err.message.startsWith("لا يجوز")) {
        return { ok: false, error: err.message };
      }
      console.error("[ServerAction Error]", err);
      return { ok: false, error: "تعذّر إتمام العملية، يرجى المحاولة مرة أخرى" };
    }
  };
}
