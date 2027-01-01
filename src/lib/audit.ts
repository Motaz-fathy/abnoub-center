import type { DbTransaction } from "@/db";
import { auditLogs } from "@/db/schema";

export type AuditScope =
  | "TECHNICAL"
  | "MEMBERS"
  | "FINANCE"
  | "WAREHOUSE"
  | "ARCHIVE"
  | "WORK";

export interface AuditEntry {
  userId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  scope: AuditScope;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
}

/**
 * Appends an immutable record to audit_logs inside the caller's transaction.
 */
export async function writeAuditLog(tx: DbTransaction, entry: AuditEntry): Promise<void> {
  await tx.insert(auditLogs).values({
    userId: entry.userId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    scope: entry.scope,
    before: entry.before ?? null,
    after: entry.after ?? null,
    ip: entry.ip ?? null,
  });
}
