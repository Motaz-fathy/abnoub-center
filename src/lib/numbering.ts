import { sql } from "drizzle-orm";
import type { DbTransaction } from "@/db";

/**
 * Generates a collision-free sequential document number inside an active DB
 * transaction using an atomic upsert row lock on number_counters.
 */
export async function nextDocumentNumber(
  tx: DbTransaction,
  key: string,
  year: number,
  prefix: string,
): Promise<string> {
  const result = await tx.execute<{ value: number }>(sql`
    INSERT INTO number_counters (key, year, value)
    VALUES (${key}, ${year}, 1)
    ON CONFLICT (key, year)
    DO UPDATE SET value = number_counters.value + 1, updated_at = NOW()
    RETURNING value
  `);

  const seq = Number(result[0]?.value ?? 1);
  return `${prefix}-${year}-${String(seq).padStart(6, "0")}`;
}
