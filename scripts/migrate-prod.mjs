import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { sql } from "drizzle-orm";
import postgres from "postgres";

function resolvePoolMax(explicitMax) {
  if (typeof explicitMax === "number" && Number.isFinite(explicitMax) && explicitMax > 0) {
    return Math.floor(explicitMax);
  }
  const envMaxRaw = process.env.DB_POOL_MAX;
  if (envMaxRaw !== undefined && envMaxRaw.trim() !== "") {
    const parsed = Number(envMaxRaw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.floor(parsed);
    }
  }
  if (process.env.VERCEL) {
    return 2;
  }
  return process.env.NODE_ENV === "production" ? 10 : 2;
}

function parseUrlSafely(connectionUrl) {
  try {
    return new URL(connectionUrl);
  } catch {
    return null;
  }
}

function resolvePrepare(connectionUrl, parsedUrl) {
  if (process.env.DB_DISABLE_PREPARE === "true") {
    return false;
  }
  if (parsedUrl) {
    if (parsedUrl.port === "6543") {
      return false;
    }
    if (parsedUrl.searchParams.get("pgbouncer") === "true") {
      return false;
    }
  } else if (
    /:6543(?:\/|\?|$)/.test(connectionUrl) ||
    /[?&]pgbouncer=true(?:&|$)/i.test(connectionUrl)
  ) {
    return false;
  }
  return true;
}

function resolveSsl(connectionUrl, parsedUrl) {
  if (process.env.DB_SSL === "disable") {
    return false;
  }

  const hostname = parsedUrl?.hostname.toLowerCase() ?? "";
  const sslMode = parsedUrl?.searchParams.get("sslmode")?.toLowerCase();

  const hasSslModeDisable =
    sslMode === "disable" || /[?&]sslmode=disable(?:&|$)/i.test(connectionUrl);
  const hasSslModeRequire =
    sslMode === "require" || /[?&]sslmode=require(?:&|$)/i.test(connectionUrl);

  const isCloudHost =
    hostname.endsWith(".neon.tech") ||
    hostname.endsWith(".supabase.co") ||
    hostname.endsWith(".supabase.com") ||
    (!parsedUrl &&
      /(\.neon\.tech|\.supabase\.co|\.supabase\.com)(?::|\/|\?|$)/i.test(connectionUrl));

  const requireTls =
    process.env.DB_SSL === "require" ||
    (!hasSslModeDisable && (hasSslModeRequire || isCloudHost));

  if (!requireTls) {
    return false;
  }

  if (process.env.DB_SSL_REJECT_UNAUTHORIZED === "false") {
    return { rejectUnauthorized: false };
  }

  return "require";
}

function buildPgOptions(connectionUrl, opts) {
  const parsedUrl = parseUrlSafely(connectionUrl);
  return {
    max: resolvePoolMax(opts?.max),
    prepare: resolvePrepare(connectionUrl, parsedUrl),
    ssl: resolveSsl(connectionUrl, parsedUrl),
    idle_timeout: process.env.VERCEL ? 10 : 20,
    connect_timeout: 10,
    max_lifetime: 300,
    fetch_types: false,
  };
}

function extractPgUsername(connectionUrl) {
  if (!connectionUrl) return null;
  try {
    const parsed = new URL(connectionUrl);
    return parsed.username ? decodeURIComponent(parsed.username) : null;
  } catch {
    return null;
  }
}

function isExtensionPrivilegeError(err) {
  if (!err || typeof err !== "object") return false;
  const cause = err.cause && typeof err.cause === "object" ? err.cause : null;
  const code = String(err.code ?? cause?.code ?? "");
  if (code === "42501" || code === "0A000") {
    return true;
  }
  const msg = `${String(err.message ?? "")} ${String(cause?.message ?? "")}`.toLowerCase();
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

async function ensureExtension(db, extName) {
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

function shouldProvisionAppRole() {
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

const url = process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("❌ DATABASE_ADMIN_URL / DATABASE_URL is not set");
  process.exit(1);
}

const client = postgres(url, buildPgOptions(url, { max: 1 }));
const db = drizzle(client);

const timeout = setTimeout(() => {
  console.error("❌ Migration timed out after 120s");
  process.exit(1);
}, 120_000);
timeout.unref();

try {
  await ensureExtension(db, "pg_trgm");
  await ensureExtension(db, "pgcrypto");
  console.log("▶ Running database migrations...");
  await migrate(db, { migrationsFolder: "./src/db/migrations" });

  if (shouldProvisionAppRole()) {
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
  } else {
    console.log("ℹ️ Skipping app role provisioning (single-role / managed PostgreSQL mode)");
  }

  console.log("✅ Schema is up to date");
} catch (e) {
  console.error("❌ Migration failed:", e);
  process.exit(1);
} finally {
  clearTimeout(timeout);
  await client.end();
}

process.exit(0);
