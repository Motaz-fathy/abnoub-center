import { config } from "dotenv";
config({ path: ".env" });

import { describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";
import { nextDocumentNumber } from "@/lib/numbering";

describe("Archive DB & numbering integrity", () => {
  it("has seeded default external parties and generates unique sequential archive numbers", async () => {
    const client = postgres(process.env.DATABASE_URL!, { max: 4 });
    const db = drizzle(client, { schema });

    try {
      const partyRows = await db.select().from(schema.parties);
      expect(partyRows.length).toBeGreaterThanOrEqual(4);
      expect(partyRows.some((p) => p.name.includes("مديرية الشباب والرياضة"))).toBe(true);

      const testKey = `ARCHIVE_TEST_${Date.now()}`;
      const nums = await Promise.all([
        db.transaction((tx) => nextDocumentNumber(tx, testKey, 2027, "IN")),
        db.transaction((tx) => nextDocumentNumber(tx, testKey, 2027, "IN")),
        db.transaction((tx) => nextDocumentNumber(tx, testKey, 2027, "IN")),
      ]);
      expect(new Set(nums).size).toBe(3);
      expect(nums).toContain("IN-2027-000001");
      expect(nums).toContain("IN-2027-000003");
    } finally {
      await client.end();
    }
  });
});
