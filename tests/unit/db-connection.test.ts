import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildPgOptions } from "@/db/connection";

const ENV_KEYS = [
  "DATABASE_URL",
  "DB_POOL_MAX",
  "DB_DISABLE_PREPARE",
  "DB_SSL",
  "DB_SSL_REJECT_UNAUTHORIZED",
  "VERCEL",
  "NODE_ENV",
] as const;

type EnvKey = (typeof ENV_KEYS)[number];

function setEnv(key: EnvKey, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) {
    delete env[key];
  } else {
    env[key] = value;
  }
}

describe("db connection options (buildPgOptions)", () => {
  const savedEnv: Partial<Record<EnvKey, string | undefined>> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      setEnv(key, undefined);
    }
    delete globalThis.__abnoubPgClient;
    delete globalThis.__abnoubDrizzleDb;
  });

  afterEach(async () => {
    if (globalThis.__abnoubPgClient) {
      await globalThis.__abnoubPgClient.end({ timeout: 1 }).catch(() => {});
    }
    delete globalThis.__abnoubPgClient;
    delete globalThis.__abnoubDrizzleDb;

    for (const key of ENV_KEYS) {
      setEnv(key, savedEnv[key]);
    }
    vi.resetModules();
  });

  describe("SSL detection", () => {
    it("enables SSL for Neon URLs", () => {
      const opts = buildPgOptions("postgresql://user:pass@ep-cool-rain-123.us-east-2.aws.neon.tech/neondb");
      expect(opts.ssl).toBe("require");
    });

    it("enables SSL for Supabase .supabase.co and .supabase.com URLs", () => {
      const coOpts = buildPgOptions("postgresql://postgres:pass@db.proj.supabase.co:5432/postgres");
      const comOpts = buildPgOptions("postgresql://postgres.proj:pass@aws-0-eu-central-1.pooler.supabase.com:6543/postgres");
      expect(coOpts.ssl).toBe("require");
      expect(comOpts.ssl).toBe("require");
    });

    it("enables SSL when sslmode=require is present in URL", () => {
      const opts = buildPgOptions("postgresql://user:pass@custom-pg.internal:5432/app?sslmode=require");
      expect(opts.ssl).toBe("require");
    });

    it("respects sslmode=disable even on cloud hostnames when DB_SSL is unset", () => {
      const opts = buildPgOptions("postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=disable");
      expect(opts.ssl).toBe(false);
    });

    it("disables SSL when DB_SSL=disable even with cloud URL or sslmode=require", () => {
      process.env.DB_SSL = "disable";
      const opts = buildPgOptions("postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require");
      expect(opts.ssl).toBe(false);
    });

    it("enables SSL on local host when DB_SSL=require", () => {
      process.env.DB_SSL = "require";
      const opts = buildPgOptions("postgresql://postgres:pass@127.0.0.1:5435/abnoub");
      expect(opts.ssl).toBe("require");
    });

    it("supports DB_SSL_REJECT_UNAUTHORIZED=false when TLS is enabled", () => {
      process.env.DB_SSL_REJECT_UNAUTHORIZED = "false";
      const opts = buildPgOptions("postgresql://user:pass@ep-test.neon.tech/neondb");
      expect(opts.ssl).toEqual({ rejectUnauthorized: false });
    });

    it("keeps local 127.0.0.1, localhost, and Docker db non-SSL by default", () => {
      expect(buildPgOptions("postgresql://abnoub_app:pass@127.0.0.1:5435/abnoub").ssl).toBe(false);
      expect(buildPgOptions("postgresql://abnoub_app:pass@localhost:5432/abnoub").ssl).toBe(false);
      expect(buildPgOptions("postgresql://abnoub_app:pass@db:5432/abnoub").ssl).toBe(false);
    });
  });

  describe("prepared statements (prepare)", () => {
    it("sets prepare=false for port 6543 (Supabase transaction pooler)", () => {
      const opts = buildPgOptions("postgresql://postgres.proj:pass@aws-0-eu-central-1.pooler.supabase.com:6543/postgres");
      expect(opts.prepare).toBe(false);
    });

    it("sets prepare=false when pgbouncer=true is in query params", () => {
      const opts = buildPgOptions("postgresql://user:pass@pg-pooler.example.com:5432/db?pgbouncer=true");
      expect(opts.prepare).toBe(false);
    });

    it("sets prepare=false when DB_DISABLE_PREPARE=true", () => {
      process.env.DB_DISABLE_PREPARE = "true";
      const opts = buildPgOptions("postgresql://user:pass@127.0.0.1:5435/abnoub");
      expect(opts.prepare).toBe(false);
    });

    it("keeps prepare=true by default on direct connections", () => {
      const opts = buildPgOptions("postgresql://user:pass@ep-test.neon.tech:5432/neondb?sslmode=require");
      expect(opts.prepare).toBe(true);
    });
  });

  describe("pool size (max)", () => {
    it("defaults to 5 in development/test and 10 in production", () => {
      setEnv("NODE_ENV", "test");
      expect(buildPgOptions("postgresql://user:pass@localhost:5432/db").max).toBe(5);

      setEnv("NODE_ENV", "production");
      expect(buildPgOptions("postgresql://user:pass@localhost:5432/db").max).toBe(10);
    });

    it("defaults to 10 on Vercel to avoid PgBouncer pipelining hangs", () => {
      setEnv("NODE_ENV", "production");
      setEnv("VERCEL", "1");
      expect(buildPgOptions("postgresql://user:pass@localhost:5432/db").max).toBe(10);
    });

    it("uses DB_POOL_MAX when valid and positive", () => {
      process.env.VERCEL = "1";
      process.env.DB_POOL_MAX = "7";
      expect(buildPgOptions("postgresql://user:pass@localhost:5432/db").max).toBe(7);
    });

    it("guards against NaN and non-positive DB_POOL_MAX values", () => {
      process.env.VERCEL = "1";

      process.env.DB_POOL_MAX = "not-a-number";
      expect(buildPgOptions("postgresql://user:pass@localhost:5432/db").max).toBe(10);

      process.env.DB_POOL_MAX = "0";
      expect(buildPgOptions("postgresql://user:pass@localhost:5432/db").max).toBe(10);

      process.env.DB_POOL_MAX = "-5";
      expect(buildPgOptions("postgresql://user:pass@localhost:5432/db").max).toBe(10);
    });

    it("honors explicit opts.max override over VERCEL and DB_POOL_MAX", () => {
      process.env.VERCEL = "1";
      process.env.DB_POOL_MAX = "8";
      expect(buildPgOptions("postgresql://user:pass@localhost:5432/db", { max: 1 }).max).toBe(1);
    });
  });

  describe("serverless timeouts & fetch_types", () => {
    it("sets idle_timeout=20 outside Vercel and idle_timeout=10 on Vercel", () => {
      const localOpts = buildPgOptions("postgresql://user:pass@localhost:5432/db");
      expect(localOpts.idle_timeout).toBe(20);

      setEnv("VERCEL", "1");
      const vercelOpts = buildPgOptions("postgresql://postgres.proj:pass@aws-0-eu-central-1.pooler.supabase.com:6543/postgres");
      expect(vercelOpts.idle_timeout).toBe(10);
    });

    it("sets connect_timeout=10, max_lifetime=300, and fetch_types=false", () => {
      const poolerOpts = buildPgOptions("postgresql://postgres.proj:pass@aws-0-eu-central-1.pooler.supabase.com:6543/postgres");
      expect(poolerOpts.connect_timeout).toBe(10);
      expect(poolerOpts.max_lifetime).toBe(300);
      expect(poolerOpts.fetch_types).toBe(false);

      const directOpts = buildPgOptions("postgresql://user:pass@127.0.0.1:5435/abnoub");
      expect(directOpts.connect_timeout).toBe(10);
      expect(directOpts.max_lifetime).toBe(300);
      expect(directOpts.fetch_types).toBe(false);
    });
  });

  describe("lazy db export & globalThis caching", () => {
    it("allows importing @/db without DATABASE_URL and throws only on DB access", async () => {
      delete process.env.DATABASE_URL;
      vi.resetModules();

      const mod = await import("@/db");
      expect(mod.db).toBeDefined();
      expect(() => mod.db.select()).toThrow(/DATABASE_URL is not set/);
    });

    it("caches client and drizzle instance on globalThis across production/Vercel", async () => {
      setEnv("NODE_ENV", "production");
      setEnv("VERCEL", "1");
      setEnv("DATABASE_URL", "postgresql://user:pass@127.0.0.1:5435/abnoub_test");
      vi.resetModules();

      const mod = await import("@/db");
      // Before any access, client has not been created yet
      expect(globalThis.__abnoubPgClient).toBeUndefined();
      expect(globalThis.__abnoubDrizzleDb).toBeUndefined();

      // Accessing db initializes and caches both in globalThis even in production
      expect(typeof mod.db.select).toBe("function");
      expect(mod.db.query).toBeDefined();
      expect(globalThis.__abnoubPgClient).toBeDefined();
      expect(globalThis.__abnoubDrizzleDb).toBeDefined();

      const firstClient = globalThis.__abnoubPgClient;
      const firstDb = globalThis.__abnoubDrizzleDb;
      expect(typeof mod.db.insert).toBe("function");
      expect(globalThis.__abnoubPgClient).toBe(firstClient);
      expect(globalThis.__abnoubDrizzleDb).toBe(firstDb);
    });
  });
});
