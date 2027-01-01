import { config } from "dotenv";
config({ path: ".env" });

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { sql } from "drizzle-orm";
import { createPgClient } from "./connection";

function extractPgUsername(connectionUrl: string | undefined): string | null {
  if (!connectionUrl) return null;
  try {
    const parsed = new URL(connectionUrl);
    return parsed.username ? decodeURIComponent(parsed.username) : null;
  } catch {
    return null;
  }
}

function isExtensionPrivilegeError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as { code?: unknown; message?: unknown; cause?: unknown };
  const cause =
    record.cause && typeof record.cause === "object"
      ? (record.cause as { code?: unknown; message?: unknown })
      : null;

  const code = String(record.code ?? cause?.code ?? "");
  if (code === "42501" || code === "0A000") {
    return true;
  }

  const msg = `${String(record.message ?? "")} ${String(cause?.message ?? "")}`.toLowerCase();
  return (
    msg.includes("permission denied") ||
    msg.includes("insufficient privilege") ||
    msg.includes("must be superuser") ||
    msg.includes("must be owner") ||
    msg.includes("not allowed") ||
    msg.includes("not allowlisted") ||
    msg.includes("extension")
  );
}

async function ensureExtension(db: ReturnType<typeof drizzle>, extName: "pg_trgm" | "pgcrypto") {
  try {
    if (extName === "pg_trgm") {
      await db.execute(sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    } else {
      await db.execute(sql`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
    }
  } catch (err) {
    if (isExtensionPrivilegeError(err)) {
      console.warn(
        `⚠️ Skipping CREATE EXTENSION ${extName} due to managed/insufficient privileges:`,
        err instanceof Error ? err.message : String(err),
      );
      return;
    }
    throw err;
  }
}

function shouldProvisionAppRole(): boolean {
  const explicit = process.env.DB_PROVISION_APP_ROLE?.trim().toLowerCase();
  if (explicit === "false") {
    return false;
  }
  if (explicit === "true") {
    return true;
  }
  const adminUser = extractPgUsername(process.env.DATABASE_ADMIN_URL);
  const runtimeUser = extractPgUsername(process.env.DATABASE_URL);
  return Boolean(adminUser && runtimeUser && adminUser !== runtimeUser);
}

async function main() {
  const url = process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_ADMIN_URL or DATABASE_URL is required");
  }

  const client = createPgClient(url, { max: 1 });
  const db = drizzle(client);

  try {
    console.log("▶ Enabling extensions & running migrations...");
    await ensureExtension(db, "pg_trgm");
    await ensureExtension(db, "pgcrypto");
    await migrate(db, { migrationsFolder: "./src/db/migrations" });

    if (shouldProvisionAppRole()) {
      // Ensure restricted runtime role exists & has least-privilege grants
      const appUser = process.env.POSTGRES_APP_USER || "abnoub_app";
      const appPass = process.env.POSTGRES_APP_PASSWORD || "change_me_app_password";
      await db.execute(
        sql.raw(`
          DO $$
          BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${appUser.replace(/'/g, "''")}') THEN
              CREATE ROLE "${appUser.replace(/"/g, '""')}" LOGIN PASSWORD '${appPass.replace(/'/g, "''")}';
            ELSE
              ALTER ROLE "${appUser.replace(/"/g, '""')}" WITH PASSWORD '${appPass.replace(/'/g, "''")}';
            END IF;
          END
          $$;
          GRANT USAGE ON SCHEMA public TO "${appUser.replace(/"/g, '""')}";
          GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${appUser.replace(/"/g, '""')}";
          REVOKE UPDATE, DELETE ON TABLE audit_logs FROM "${appUser.replace(/"/g, '""')}";
          GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${appUser.replace(/"/g, '""')}";
        `),
      );
      console.log("✅ Migrations and privileges applied successfully");
    } else {
      console.log("ℹ️ Skipping app role provisioning (single-role / managed PostgreSQL mode)");
      console.log("✅ Migrations applied successfully");
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("❌ Migration failed:", err);
  process.exit(1);
});
