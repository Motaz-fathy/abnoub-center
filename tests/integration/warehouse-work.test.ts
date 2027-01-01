import { config } from "dotenv";
config({ path: ".env" });

import { describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";

describe("Warehouse & Work DB integrity", () => {
  it("has seeded default warehouse & items and rejects negative stock at PostgreSQL CHECK level", async () => {
    const client = postgres(process.env.DATABASE_URL!, { max: 2 });
    const db = drizzle(client, { schema });

    try {
      const whs = await db.select().from(schema.warehouses);
      expect(whs.some((w) => w.name === "المخزن الرئيسي")).toBe(true);
      const its = await db.select().from(schema.items);
      expect(its.length).toBeGreaterThanOrEqual(4);

      // Direct negative insert must fail at PostgreSQL CHECK constraint level
      await expect(
        db.insert(schema.stockBalances).values({
          warehouseId: whs[0].id,
          itemId: its[0].id,
          quantity: -1,
        }),
      ).rejects.toThrow();
    } finally {
      await client.end();
    }
  });
});
