import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as XLSX from "xlsx";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type MockSession = {
  user: { id: string; mustChangePassword: boolean };
  roleKeys: string[];
  permissions: Set<string>;
};

let currentSession: MockSession | null = null;
let mockDbSelectQueue: unknown[][] = [];
let mockTransactionImpl: (cb: (tx: unknown) => Promise<unknown>) => Promise<unknown>;

vi.mock("@/lib/auth", () => ({
  assertSameOrigin: vi.fn(async () => {}),
  getCurrentSession: vi.fn(async () => currentSession),
  getRequestMeta: vi.fn(async () => ({ ip: "127.0.0.1", userAgent: "vitest" })),
}));

vi.mock("@/lib/audit", () => ({
  writeAuditLog: vi.fn(async () => {}),
}));

vi.mock("@/db", () => ({
  db: {
    select: vi.fn(() => {
      const nextRows = mockDbSelectQueue.shift() ?? [];
      const chain = {
        from: () => chain,
        innerJoin: () => chain,
        where: async () => nextRows,
        then: (resolve: (val: unknown[]) => unknown, reject?: (err: unknown) => unknown) =>
          Promise.resolve(nextRows).then(resolve, reject),
      };
      return chain;
    }),
    transaction: vi.fn((cb: (tx: unknown) => Promise<unknown>) => mockTransactionImpl(cb)),
  },
}));

import { GET as getFileRoute } from "@/app/api/files/[id]/route";
import { POST as uploadFileRoute } from "@/app/api/files/upload/route";
import { POST as importPreviewRoute } from "@/app/api/finance/import-preview/route";
import { saveValidatedUpload } from "@/lib/files";

const ENV_KEYS = [
  "STORAGE_PROVIDER",
  "S3_BUCKET",
  "R2_BUCKET",
  "GCS_BUCKET",
  "UPLOADS_DIR",
  "VERCEL",
] as const;

type EnvKey = (typeof ENV_KEYS)[number];

const MEMBER_ID = "11111111-1111-4111-8111-111111111111";
const FILE_ID = "22222222-2222-4222-8222-222222222222";
const LETTER_ID = "33333333-3333-4333-8333-333333333333";

function setEnv(key: EnvKey, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) {
    delete env[key];
  } else {
    env[key] = value;
  }
}

describe("API route black-box acceptance tests", () => {
  const savedEnv: Partial<Record<EnvKey, string | undefined>> = {};
  const tempDirs: string[] = [];

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      setEnv(key, undefined);
    }
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "abnoub-routes-"));
    tempDirs.push(tmpDir);
    process.env.UPLOADS_DIR = tmpDir;

    currentSession = {
      user: { id: "user-1", mustChangePassword: false },
      roleKeys: ["STAFF"],
      permissions: new Set([
        "members.member.view",
        "members.member.create",
        "archive.letter.view",
        "finance.receipt.post",
      ]),
    };
    mockDbSelectQueue = [];
    mockTransactionImpl = async (cb) => {
      const tx = {
        insert: () => ({
          values: (vals: Record<string, unknown>) => ({
            returning: async () => [{ id: FILE_ID, ...vals }],
          }),
        }),
        update: () => ({
          set: () => ({
            where: async () => [],
          }),
        }),
      };
      return cb(tx);
    };
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      setEnv(key, savedEnv[key]);
    }
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  describe("GET /api/files/[id]", () => {
    it("streams file contents with security headers when authorized", async () => {
      const pdfBytes = Buffer.from("%PDF-1.7\nstreamed-pdf-payload\n%%EOF");
      const saved = await saveValidatedUpload(pdfBytes);

      mockDbSelectQueue.push([
        {
          id: FILE_ID,
          originalName: "بطاقة العضو.pdf",
          storageKey: saved.storageKey,
          mime: "application/pdf",
          size: saved.size,
          sha256: saved.sha256,
          entityType: "MEMBER",
          entityId: MEMBER_ID,
        },
      ]);

      const res = await getFileRoute(new Request(`http://localhost/api/files/${FILE_ID}`), {
        params: Promise.resolve({ id: FILE_ID }),
      });

      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("application/pdf");
      expect(res.headers.get("Cache-Control")).toBe("private, no-store");
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(res.headers.get("Content-Disposition")).toContain(
        encodeURIComponent("بطاقة العضو.pdf"),
      );

      const body = Buffer.from(await res.arrayBuffer());
      expect(body.equals(pdfBytes)).toBe(true);
    });

    it("returns 404 when storage throws StorageNotFoundError", async () => {
      mockDbSelectQueue.push([
        {
          id: FILE_ID,
          originalName: "missing.pdf",
          storageKey: "non-existent-object.pdf",
          mime: "application/pdf",
          size: 128,
          sha256: "a".repeat(64),
          entityType: "MEMBER",
          entityId: MEMBER_ID,
        },
      ]);

      const res = await getFileRoute(new Request(`http://localhost/api/files/${FILE_ID}`), {
        params: Promise.resolve({ id: FILE_ID }),
      });

      expect(res.status).toBe(404);
      const json = (await res.json()) as { error: string };
      expect(json.error).toBe("الملف غير موجود في التخزين");
    });

    it("returns 503 when storage backend is misconfigured on Vercel", async () => {
      process.env.VERCEL = "1";
      mockDbSelectQueue.push([
        {
          id: FILE_ID,
          originalName: "doc.pdf",
          storageKey: "some-key.pdf",
          mime: "application/pdf",
          size: 128,
          sha256: "a".repeat(64),
          entityType: "MEMBER",
          entityId: MEMBER_ID,
        },
      ]);

      const res = await getFileRoute(new Request(`http://localhost/api/files/${FILE_ID}`), {
        params: Promise.resolve({ id: FILE_ID }),
      });

      expect(res.status).toBe(503);
      const json = (await res.json()) as { error: string };
      expect(json.error).toBe("تعذر قراءة الملف من التخزين");
    });

    it("denies access (403) to CONFIDENTIAL correspondence without referral", async () => {
      mockDbSelectQueue.push(
        [
          {
            id: FILE_ID,
            originalName: "secret.pdf",
            storageKey: "secret.pdf",
            mime: "application/pdf",
            size: 128,
            sha256: "a".repeat(64),
            entityType: "CORRESPONDENCE",
            entityId: LETTER_ID,
          },
        ],
        [{ confidentiality: "CONFIDENTIAL", createdById: "other-user" }],
        [],
      );

      const res = await getFileRoute(new Request(`http://localhost/api/files/${FILE_ID}`), {
        params: Promise.resolve({ id: FILE_ID }),
      });

      expect(res.status).toBe(403);
    });
  });

  describe("POST /api/files/upload", () => {
    function makeUploadRequest(file: File): Request {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("entityType", "MEMBER");
      formData.append("entityId", MEMBER_ID);
      formData.append("documentKind", "NATIONAL_ID_CARD");
      return new Request("http://localhost/api/files/upload", {
        method: "POST",
        body: formData,
      });
    }

    it("persists validated upload and returns 201", async () => {
      const pdfBytes = Buffer.from("%PDF-1.4\nvalid-upload\n%%EOF");
      const file = new File([pdfBytes], "id-card.pdf", { type: "application/pdf" });

      const res = await uploadFileRoute(makeUploadRequest(file));
      expect(res.status).toBe(201);

      const json = (await res.json()) as { ok: boolean; data: { storageKey: string } };
      expect(json.ok).toBe(true);
      expect(fs.existsSync(path.join(process.env.UPLOADS_DIR!, json.data.storageKey))).toBe(true);
    });

    it("cleans up orphaned stored object if DB transaction fails", async () => {
      mockTransactionImpl = async () => {
        throw new Error("Simulated DB transaction failure");
      };

      const pdfBytes = Buffer.from("%PDF-1.4\norphan-cleanup-test\n%%EOF");
      const file = new File([pdfBytes], "id-card.pdf", { type: "application/pdf" });

      const res = await uploadFileRoute(makeUploadRequest(file));
      expect(res.status).toBe(400);

      // Verify no orphan file remains in storage directory
      const remaining = fs.readdirSync(process.env.UPLOADS_DIR!);
      expect(remaining).toHaveLength(0);
    });

    it("returns 503 StorageConfigError when VERCEL=1 has no cloud storage configured", async () => {
      process.env.VERCEL = "1";
      const pdfBytes = Buffer.from("%PDF-1.4\nvercel-unconfigured\n%%EOF");
      const file = new File([pdfBytes], "id-card.pdf", { type: "application/pdf" });

      const res = await uploadFileRoute(makeUploadRequest(file));
      expect(res.status).toBe(503);
      const json = (await res.json()) as { ok: boolean; error: string };
      expect(json.ok).toBe(false);
      expect(json.error).toContain("خدمة التخزين غير مهيأة");
    });

    it("enforces 4 MB Vercel ceiling on upload route", async () => {
      process.env.VERCEL = "1";
      const oversized = Buffer.alloc(4 * 1024 * 1024 + 1);
      oversized.write("%PDF-1.4");
      const file = new File([oversized], "big.pdf", { type: "application/pdf" });

      const res = await uploadFileRoute(makeUploadRequest(file));
      expect(res.status).toBe(400);
      const json = (await res.json()) as { ok: boolean; error: string };
      expect(json.ok).toBe(false);
      expect(json.error).toContain("4 ميجابايت");
    });
  });

  describe("POST /api/finance/import-preview", () => {
    it("rejects Excel files exceeding 4 MB when VERCEL=1", async () => {
      process.env.VERCEL = "1";
      const oversized = new Uint8Array(4 * 1024 * 1024 + 1);
      const file = new File([oversized], "large-budget.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const formData = new FormData();
      formData.append("file", file);
      formData.append("importType", "REVENUE");

      const res = await importPreviewRoute(
        new Request("http://localhost/api/finance/import-preview", {
          method: "POST",
          body: formData,
        }),
      );

      expect(res.status).toBe(400);
      const json = (await res.json()) as { ok: boolean; error: string };
      expect(json.ok).toBe(false);
      expect(json.error).toContain("4 ميجابايت");
    });

    it("parses valid Excel file under 4 MB when VERCEL=1", async () => {
      process.env.VERCEL = "1";
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet([
        {
          التاريخ: "2026-07-01",
          الدافع: "محمد أحمد",
          الفئة: "اشتراكات أعضاء",
          المبلغ: "250",
        },
      ]);
      XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
      const xlsxBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

      mockDbSelectQueue.push([
        {
          categoryName: "اشتراكات أعضاء",
          budgetLineId: "line-1",
          budgetLineName: "إيرادات الاشتراكات",
        },
      ]);

      const file = new File([new Uint8Array(xlsxBuf)], "revenues.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const formData = new FormData();
      formData.append("file", file);
      formData.append("importType", "REVENUE");

      const res = await importPreviewRoute(
        new Request("http://localhost/api/finance/import-preview", {
          method: "POST",
          body: formData,
        }),
      );

      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        ok: boolean;
        data: { totalRows: number; validRows: unknown[]; totalAmount: string };
      };
      expect(json.ok).toBe(true);
      expect(json.data.totalRows).toBe(1);
      expect(json.data.validRows).toHaveLength(1);
      expect(json.data.totalAmount).toBe("250.00");
    });
  });
});
