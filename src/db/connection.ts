import postgres from "postgres";

export interface PgClientOptions {
  max?: number;
}

function resolvePoolMax(explicitMax?: number): number {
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

  // Keep pool >= 10 on Vercel so concurrent Promise.all queries never trigger
  // postgres.js query pipelining over PgBouncer transaction pooler (port 6543),
  // which hangs indefinitely when prepare=false and concurrency > max.
  if (process.env.VERCEL) {
    return 10;
  }
  return process.env.NODE_ENV === "production" ? 10 : 5;
}

function parseUrlSafely(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function resolvePrepare(url: string, parsedUrl: URL | null): boolean {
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
  } else {
    if (/:6543(?:\/|\?|$)/.test(url) || /[?&]pgbouncer=true(?:&|$)/i.test(url)) {
      return false;
    }
  }
  return true;
}

function resolveSsl(
  url: string,
  parsedUrl: URL | null,
): postgres.Options<Record<string, never>>["ssl"] {
  if (process.env.DB_SSL === "disable") {
    return false;
  }

  const hostname = parsedUrl?.hostname.toLowerCase() ?? "";
  const sslMode = parsedUrl?.searchParams.get("sslmode")?.toLowerCase();

  const hasSslModeDisable =
    sslMode === "disable" || /[?&]sslmode=disable(?:&|$)/i.test(url);
  const hasSslModeRequire =
    sslMode === "require" || /[?&]sslmode=require(?:&|$)/i.test(url);

  const isCloudHost =
    hostname.endsWith(".neon.tech") ||
    hostname.endsWith(".supabase.co") ||
    hostname.endsWith(".supabase.com") ||
    (!parsedUrl &&
      /(\.neon\.tech|\.supabase\.co|\.supabase\.com)(?::|\/|\?|$)/i.test(url));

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

export function buildPgOptions(
  url: string,
  opts?: PgClientOptions,
): postgres.Options<Record<string, never>> {
  const parsedUrl = parseUrlSafely(url);
  return {
    max: resolvePoolMax(opts?.max),
    prepare: resolvePrepare(url, parsedUrl),
    ssl: resolveSsl(url, parsedUrl),
    idle_timeout: process.env.VERCEL ? 10 : 20,
    connect_timeout: 10,
    max_lifetime: 300,
    fetch_types: false,
  };
}

export function createPgClient(url: string, opts?: PgClientOptions): postgres.Sql {
  return postgres(url, buildPgOptions(url, opts));
}
