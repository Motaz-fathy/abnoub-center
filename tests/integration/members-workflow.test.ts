import { config } from "dotenv";
config({ path: ".env" });

import { describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";

describe("Members & Subscriptions DB integrity", () => {
  it("has seeded WORKING and AFFILIATE categories and document requirements", async () => {
    const client = postgres(process.env.DATABASE_URL!, { max: 2 });
    const db = drizzle(client, { schema });

    try {
      const cats = await db.select().from(schema.membershipCategories);
      const keys = cats.map((c) => c.key);
      expect(keys).toContain("WORKING");
      expect(keys).toContain("AFFILIATE");

      const affiliate = cats.find((c) => c.key === "AFFILIATE")!;
      expect(affiliate.minAge).toBe(7);

      const reqs = await db
        .select()
        .from(schema.documentRequirements)
        .where(
          and(
            eq(schema.documentRequirements.categoryKey, "AFFILIATE"),
            eq(schema.documentRequirements.required, true),
          ),
        );
      const requiredKinds = reqs.map((r) => r.documentKind);
      expect(requiredKinds).toContain("PERSONAL_PHOTO");
      expect(requiredKinds).toContain("BIRTH_CERTIFICATE");
      expect(requiredKinds).not.toContain("GUARDIAN_ID_CARD");
    } finally {
      await client.end();
    }
  });
});
