import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let mockHeaders = new Headers();

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => mockHeaders),
  cookies: vi.fn(async () => ({
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  })),
}));

import { assertSameOrigin, hashSessionToken, isCookieSecure } from "@/lib/auth";

const ENV_KEYS = [
  "NEXT_PHASE",
  "SESSION_SECRET",
  "ALLOW_INSECURE_HTTP",
  "APP_HOST",
  "VERCEL_URL",
  "VERCEL_PROJECT_PRODUCTION_URL",
  "ALLOWED_ORIGINS",
] as const;

type EnvSnapshot = Record<(typeof ENV_KEYS)[number], string | undefined>;

function captureEnv(): EnvSnapshot {
  const snapshot = {} as EnvSnapshot;
  for (const key of ENV_KEYS) {
    snapshot[key] = process.env[key];
  }
  return snapshot;
}

function restoreEnv(snapshot: EnvSnapshot) {
  for (const key of ENV_KEYS) {
    const val = snapshot[key];
    if (val === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = val;
    }
  }
}

describe("auth origin & runtime security helpers", () => {
  let envSnapshot: EnvSnapshot;

  beforeEach(() => {
    envSnapshot = captureEnv();
    mockHeaders = new Headers();
    delete process.env.APP_HOST;
    delete process.env.VERCEL_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.ALLOWED_ORIGINS;
    delete process.env.ALLOW_INSECURE_HTTP;
    delete process.env.NEXT_PHASE;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    restoreEnv(envSnapshot);
  });

  describe("assertSameOrigin", () => {
    it("allows requests without an Origin header", async () => {
      mockHeaders = new Headers({ host: "abnoub-center.vercel.app" });
      await expect(assertSameOrigin()).resolves.toBeUndefined();
    });

    it("allows valid same-origin requests", async () => {
      mockHeaders = new Headers({
        origin: "https://abnoub-center.vercel.app",
        host: "abnoub-center.vercel.app",
      });
      await expect(assertSameOrigin()).resolves.toBeUndefined();
    });

    it("accepts the first host in a comma-separated x-forwarded-host header", async () => {
      mockHeaders = new Headers({
        origin: "https://abnoub-center.vercel.app",
        "x-forwarded-host": "abnoub-center.vercel.app, edge-proxy.internal",
        host: "localhost:3000",
      });
      await expect(assertSameOrigin()).resolves.toBeUndefined();
    });

    it("rejects when only a trailing entry in x-forwarded-host matches Origin", async () => {
      mockHeaders = new Headers({
        origin: "https://evil.example",
        "x-forwarded-host": "abnoub-center.vercel.app, evil.example",
      });
      await expect(assertSameOrigin()).rejects.toThrow("طلب غير موثوق المصدر");
    });

    it('throws "طلب غير موثوق المصدر" on malformed Origin ("null")', async () => {
      mockHeaders = new Headers({
        origin: "null",
        host: "abnoub-center.vercel.app",
      });
      await expect(assertSameOrigin()).rejects.toThrow("طلب غير موثوق المصدر");
    });

    it('throws "طلب غير موثوق المصدر" on unparseable or hostless Origin', async () => {
      mockHeaders = new Headers({
        origin: "not-a-valid-url",
        host: "abnoub-center.vercel.app",
      });
      await expect(assertSameOrigin()).rejects.toThrow("طلب غير موثوق المصدر");

      mockHeaders = new Headers({
        origin: "data:text/plain,hello",
        host: "abnoub-center.vercel.app",
      });
      await expect(assertSameOrigin()).rejects.toThrow("طلب غير موثوق المصدر");
    });

    it('throws "طلب غير موثوق المصدر" on mismatched Origin', async () => {
      mockHeaders = new Headers({
        origin: "https://attacker.example",
        host: "abnoub-center.vercel.app",
      });
      await expect(assertSameOrigin()).rejects.toThrow("طلب غير موثوق المصدر");
    });

    it("allows configured VERCEL_URL, APP_HOST, and ALLOWED_ORIGINS", async () => {
      process.env.VERCEL_URL = "abnoub-preview-123.vercel.app";
      process.env.APP_HOST = "center.abnoub.local";
      process.env.ALLOWED_ORIGINS = "https://portal.abnoub.org, custom.example:8443";

      mockHeaders = new Headers({
        origin: "https://abnoub-preview-123.vercel.app",
        host: "internal.vercel.local",
      });
      await expect(assertSameOrigin()).resolves.toBeUndefined();

      mockHeaders = new Headers({
        origin: "https://portal.abnoub.org",
        host: "internal.vercel.local",
      });
      await expect(assertSameOrigin()).resolves.toBeUndefined();

      mockHeaders = new Headers({
        origin: "https://center.abnoub.local",
        host: "internal.vercel.local",
      });
      await expect(assertSameOrigin()).resolves.toBeUndefined();
    });
  });

  describe("isCookieSecure", () => {
    it("returns false outside production", () => {
      vi.stubEnv("NODE_ENV", "test");
      expect(isCookieSecure()).toBe(false);

      vi.stubEnv("NODE_ENV", "development");
      expect(isCookieSecure()).toBe(false);
      vi.unstubAllEnvs();
    });

    it("returns true in production unless ALLOW_INSECURE_HTTP is true", () => {
      vi.stubEnv("NODE_ENV", "production");
      expect(isCookieSecure()).toBe(true);

      process.env.ALLOW_INSECURE_HTTP = "true";
      expect(isCookieSecure()).toBe(false);
      vi.unstubAllEnvs();
    });
  });

  describe("hashSessionToken", () => {
    it("hashes tokens in test/dev even without SESSION_SECRET", () => {
      vi.stubEnv("NODE_ENV", "test");
      delete process.env.SESSION_SECRET;
      const digest = hashSessionToken("sample-token");
      expect(digest).toMatch(/^[a-f0-9]{64}$/);
      vi.unstubAllEnvs();
    });

    it("throws in production runtime when SESSION_SECRET is missing or empty", () => {
      vi.stubEnv("NODE_ENV", "production");
      delete process.env.SESSION_SECRET;
      expect(() => hashSessionToken("sample-token")).toThrow(/SESSION_SECRET/);

      process.env.SESSION_SECRET = "   ";
      expect(() => hashSessionToken("sample-token")).toThrow(/SESSION_SECRET/);
      vi.unstubAllEnvs();
    });

    it("works in production runtime when SESSION_SECRET is set and during build phase", () => {
      vi.stubEnv("NODE_ENV", "production");
      process.env.SESSION_SECRET = "a-very-strong-production-secret-at-least-32-chars";
      expect(hashSessionToken("sample-token")).toMatch(/^[a-f0-9]{64}$/);

      delete process.env.SESSION_SECRET;
      process.env.NEXT_PHASE = "phase-production-build";
      expect(hashSessionToken("sample-token")).toMatch(/^[a-f0-9]{64}$/);
      vi.unstubAllEnvs();
    });
  });
});
