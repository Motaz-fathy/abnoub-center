import { config } from "dotenv";
config({ path: ".env" });

import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { nextDocumentNumber } from "@/lib/numbering";

describe("Finance 2026/2027 Budget & concurrency integrity", () => {
  it("matches exact 2026/2027 seeded budget totals (1,250,000 / 345,000 / 905,000) and workbook mappings", async () => {
    const client = postgres(process.env.DATABASE_URL!, { max: 4 });
    const db = drizzle(client, { schema });

    try {
      const [fy] = await db
        .select()
        .from(schema.fiscalYears)
        .where(eq(schema.fiscalYears.name, "2026/2027"));
      expect(fy).toBeDefined();

      const lines = await db
        .select()
        .from(schema.budgetLines)
        .where(eq(schema.budgetLines.fiscalYearId, fy.id));

      const sumByType = (t: string) =>
        lines
          .filter((l) => l.type === t)
          .reduce((acc, l) => acc.plus(new Decimal(l.plannedAmount)), new Decimal(0))
          .toFixed(2);

      expect(sumByType("INCOME")).toBe("1250000.00");
      expect(sumByType("DEDUCTION")).toBe("345000.00");
      expect(sumByType("EXPENSE")).toBe("905000.00");

      const mappings = await db.select().from(schema.workbookCategoryMappings);
      expect(mappings.filter((m) => m.direction === "REVENUE").length).toBe(14);
      expect(mappings.filter((m) => m.direction === "EXPENSE").length).toBe(13);

      // Concurrent receipt numbering check
      const key = `REC_CONC_${Date.now()}`;
      const nums = await Promise.all(
        Array.from({ length: 8 }, () =>
          db.transaction((tx) => nextDocumentNumber(tx, key, 2027, "REC")),
        ),
      );
      expect(new Set(nums).size).toBe(8);
    } finally {
      await client.end();
    }
  });
});
