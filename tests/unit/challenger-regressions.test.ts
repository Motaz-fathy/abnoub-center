import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let mockHeaders = new Headers();
const executedSqlStrings: string[] = [];

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => mockHeaders),
  cookies: vi.fn(async () => ({
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  })),
}));

vi.mock("dotenv", () => ({
  config: vi.fn(),
}));

vi.mock("postgres", () => ({
  default: vi.fn(() => ({
    end: vi.fn(async () => {}),
  })),
}));

vi.mock("drizzle-orm/postgres-js", () => ({
  drizzle: vi.fn(() => ({
    execute: vi.fn(async (query: unknown) => {
      executedSqlStrings.push(JSON.stringify(query));
      return [];
    }),
  })),
}));

vi.mock("drizzle-orm/postgres-js/migrator", () => ({
  migrate: vi.fn(async () => {}),
}));

import { assertSameOrigin } from "@/lib/auth";

describe("Gate 2 challenger regressions", () => {
  const savedEnv: Record<string, string | undefined> = {};
  const ENV_KEYS = [
    "APP_HOST",
    "VERCEL_URL",
    "VERCEL_PROJECT_PRODUCTION_URL",
    "ALLOWED_ORIGINS",
    "DATABASE_URL",
    "DATABASE_ADMIN_URL",
    "DB_PROVISION_APP_ROLE",
  ];

  beforeEach(() => {
    mockHeaders = new Headers();
    executedSqlStrings.length = 0;
    for (const k of ENV_KEYS) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    vi.resetModules();
  });

  it("rejects attacker Origin when x-forwarded-host has an empty leading entry (', host')", async () => {
    mockHeaders = new Headers({
      origin: "https://attacker.example",
      "x-forwarded-host": ", abnoub-center.vercel.app",
      host: "abnoub-center.vercel.app",
    });

    await expect(assertSameOrigin()).rejects.toThrow("طلب غير موثوق المصدر");
  });

  it("rejects attacker Origin when host and x-forwarded-host headers are absent", async () => {
    process.env.APP_HOST = "center.abnoub.local";
    mockHeaders = new Headers({
      origin: "https://attacker.example",
    });

    await expect(assertSameOrigin()).rejects.toThrow("طلب غير موثوق المصدر");
  });

  it("respects DB_PROVISION_APP_ROLE=false even when DATABASE_ADMIN_URL and DATABASE_URL have distinct usernames", async () => {
    process.env.DB_PROVISION_APP_ROLE = "false";
    process.env.DATABASE_ADMIN_URL =
      "postgresql://postgres:secret@db.projref.supabase.co:5432/postgres";
    process.env.DATABASE_URL =
      "postgresql://postgres.projref:secret@aws-0-eu-central-1.pooler.supabase.com:6543/postgres";

    vi.resetModules();
    await import("@/db/migrate");
    await new Promise((r) => setTimeout(r, 30));

    const ranCreateRole = executedSqlStrings.some((s) => s.includes("CREATE ROLE"));
    expect(ranCreateRole).toBe(false);
  });
});
