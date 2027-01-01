import { config } from "dotenv";
config({ path: ".env" });

import { describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { nextDocumentNumber } from "@/lib/numbering";

describe("PostgreSQL security & concurrency invariants", () => {
  it("generates unique sequential document numbers under concurrent transactions", async () => {
    const adminUrl = process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL!;
    const client = postgres(adminUrl, { max: 10 });
    const db = drizzle(client, { schema });

    try {
      const testKey = `TEST_CONC_${Date.now()}`;
      const results = await Promise.all(
        Array.from({ length: 10 }, () =>
          db.transaction((tx) => nextDocumentNumber(tx, testKey, 2027, "TST")),
        ),
      );
      const unique = new Set(results);
      expect(unique.size).toBe(10);
      expect(results.some((r) => r === "TST-2027-000001")).toBe(true);
      expect(results.some((r) => r === "TST-2027-000010")).toBe(true);
    } finally {
      await client.end();
    }
  });

  it("enforces append-only AuditLog (rejects UPDATE and DELETE)", async () => {
    const runtimeUrl = process.env.DATABASE_URL!;
    const client = postgres(runtimeUrl, { max: 2 });
    const db = drizzle(client, { schema });

    try {
      const [inserted] = await db
        .insert(schema.auditLogs)
        .values({
          action: "INTEGRATION_TEST_EVENT",
          entityType: "System",
          scope: "TECHNICAL",
        })
        .returning();

      await expect(
        db
          .update(schema.auditLogs)
          .set({ action: "TAMPERED" })
          .where(eq(schema.auditLogs.id, inserted.id)),
      ).rejects.toThrow();

      await expect(
        db.delete(schema.auditLogs).where(eq(schema.auditLogs.id, inserted.id)),
      ).rejects.toThrow();
    } finally {
      await client.end();
    }
  });
});
