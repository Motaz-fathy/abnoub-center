import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getStorageAdapter,
  resolveStorageProvider,
  sanitizeStorageKey,
  StorageConfigError,
  StorageNotFoundError,
} from "@/lib/storage";
import {
  deleteStoredFile,
  detectAllowedMime,
  getMaxUploadBytes,
  MAX_UPLOAD_BYTES,
  readStoredFile,
  readStoredFileStream,
  saveValidatedUpload,
  VERCEL_MAX_UPLOAD_BYTES,
} from "@/lib/files";

const ENV_KEYS = [
  "STORAGE_PROVIDER",
  "S3_BUCKET",
  "R2_BUCKET",
  "S3_REGION",
  "S3_ENDPOINT",
  "S3_ACCESS_KEY_ID",
  "AWS_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "AWS_SECRET_ACCESS_KEY",
  "S3_KEY_PREFIX",
  "S3_FORCE_PATH_STYLE",
  "GCS_BUCKET",
  "GCS_KEY_PREFIX",
  "GCS_SERVICE_ACCOUNT_JSON",
  "GOOGLE_APPLICATION_CREDENTIALS",
  "UPLOADS_DIR",
  "VERCEL",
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

async function drainWebStream(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const reader = stream.getReader();
  const chunks: Buffer[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

describe("cloud object storage & files helpers", () => {
  const savedEnv: Partial<Record<EnvKey, string | undefined>> = {};
  const tempDirs: string[] = [];

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      setEnv(key, undefined);
    }
  });

  afterEach(() => {
    vi.doUnmock("@aws-sdk/client-s3");
    vi.doUnmock("@google-cloud/storage");
    vi.resetModules();

    for (const key of ENV_KEYS) {
      setEnv(key, savedEnv[key]);
    }
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  describe("resolveStorageProvider", () => {
    it("defaults to local outside Vercel when no cloud env vars are set", () => {
      expect(resolveStorageProvider()).toBe("local");
    });

    it("throws StorageConfigError on VERCEL=1 when cloud storage is unconfigured", () => {
      process.env.VERCEL = "1";
      expect(() => resolveStorageProvider()).toThrow(StorageConfigError);
      expect(() => resolveStorageProvider()).toThrow("إعدادات التخزين السحابي مفقودة في بيئة Vercel");
    });

    it("auto-detects s3, r2, and gcs when buckets are set", () => {
      process.env.S3_BUCKET = "my-s3-bucket";
      expect(resolveStorageProvider()).toBe("s3");

      delete process.env.S3_BUCKET;
      process.env.R2_BUCKET = "my-r2-bucket";
      expect(resolveStorageProvider()).toBe("r2");

      delete process.env.R2_BUCKET;
      process.env.GCS_BUCKET = "my-gcs-bucket";
      expect(resolveStorageProvider()).toBe("gcs");
    });

    it("honors explicit STORAGE_PROVIDER and rejects unknown values", () => {
      process.env.STORAGE_PROVIDER = " R2 ";
      expect(resolveStorageProvider()).toBe("r2");

      process.env.STORAGE_PROVIDER = "gcs";
      expect(resolveStorageProvider()).toBe("gcs");

      process.env.STORAGE_PROVIDER = "s3";
      expect(resolveStorageProvider()).toBe("s3");

      process.env.STORAGE_PROVIDER = "local";
      expect(resolveStorageProvider()).toBe("local");

      process.env.STORAGE_PROVIDER = "ftp";
      expect(() => resolveStorageProvider()).toThrow(StorageConfigError);
    });
  });

  describe("sanitizeStorageKey", () => {
    it("accepts clean keys and rejects path traversal or invalid keys", () => {
      expect(sanitizeStorageKey("550e8400-e29b-41d4-a716-446655440000.pdf")).toBe(
        "550e8400-e29b-41d4-a716-446655440000.pdf",
      );
      expect(sanitizeStorageKey("folder/file.png")).toBe("folder/file.png");

      for (const bad of [
        "",
        "../secret.pdf",
        "a/../b.pdf",
        "/etc/passwd",
        "a\\b.pdf",
        "C:file.pdf",
        "bad\0.pdf",
        "a//b.pdf",
      ]) {
        expect(() => sanitizeStorageKey(bad)).toThrow(StorageConfigError);
      }
    });
  });

  describe("provider config validation (fail loudly)", () => {
    it("fails loudly for s3/r2 when bucket, endpoint, or credentials are missing", async () => {
      process.env.STORAGE_PROVIDER = "s3";
      await expect(getStorageAdapter()).rejects.toThrow(StorageConfigError);

      process.env.S3_BUCKET = "bucket-1";
      await expect(getStorageAdapter()).rejects.toThrow(StorageConfigError);

      process.env.STORAGE_PROVIDER = "r2";
      process.env.S3_ACCESS_KEY_ID = "key";
      process.env.S3_SECRET_ACCESS_KEY = "secret";
      await expect(getStorageAdapter()).rejects.toThrow(StorageConfigError);
    });

    it("fails loudly for gcs when bucket or Vercel credentials are missing or JSON is invalid", async () => {
      process.env.STORAGE_PROVIDER = "gcs";
      await expect(getStorageAdapter()).rejects.toThrow(StorageConfigError);

      process.env.GCS_BUCKET = "gcs-bucket";
      process.env.VERCEL = "1";
      await expect(getStorageAdapter()).rejects.toThrow(StorageConfigError);

      process.env.GCS_SERVICE_ACCOUNT_JSON = "not-valid-json";
      await expect(getStorageAdapter()).rejects.toThrow(StorageConfigError);
    });
  });

  describe("local storage adapter", () => {
    it("supports putObject, getObject, getObjectStream, deleteObject, and StorageNotFoundError", async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "abnoub-storage-"));
      tempDirs.push(tmpDir);
      process.env.UPLOADS_DIR = tmpDir;

      const adapter = await getStorageAdapter();
      expect(adapter.provider).toBe("local");

      const payload = Buffer.from("%PDF-1.4\nhello world", "utf8");
      await adapter.putObject({
        key: "doc-1.pdf",
        body: payload,
        contentType: "application/pdf",
      });

      const readBack = await adapter.getObject("doc-1.pdf");
      expect(readBack.equals(payload)).toBe(true);

      const stream = await adapter.getObjectStream("doc-1.pdf");
      const streamed = await drainWebStream(stream);
      expect(streamed.equals(payload)).toBe(true);

      await adapter.deleteObject("doc-1.pdf");
      await expect(adapter.getObject("doc-1.pdf")).rejects.toThrow(StorageNotFoundError);
      await expect(adapter.getObjectStream("doc-1.pdf")).rejects.toThrow(StorageNotFoundError);
      // deleteObject is idempotent
      await expect(adapter.deleteObject("doc-1.pdf")).resolves.toBeUndefined();

      // Traversal rejected
      await expect(adapter.getObject("../outside.pdf")).rejects.toThrow(StorageConfigError);
    });
  });

  describe("S3 / R2 adapter (mocked @aws-sdk/client-s3)", () => {
    it("handles put, get, stream, delete, key prefix, and 404 mapping", async () => {
      const store = new Map<string, { body: Buffer; contentType?: string }>();
      const capturedConfigs: Record<string, unknown>[] = [];

      class MockS3Client {
        constructor(config: Record<string, unknown>) {
          capturedConfigs.push(config);
        }
        async send(command: { type: string; input: Record<string, unknown> }) {
          const key = String(command.input.Key ?? "");
          if (command.type === "put") {
            store.set(key, {
              body: Buffer.from(command.input.Body as Uint8Array),
              contentType: command.input.ContentType as string | undefined,
            });
            return {};
          }
          if (command.type === "get") {
            const found = store.get(key);
            if (!found) {
              const err = Object.assign(new Error("NoSuchKey"), {
                name: "NoSuchKey",
                $metadata: { httpStatusCode: 404 },
              });
              throw err;
            }
            return {
              Body: {
                transformToByteArray: async () => new Uint8Array(found.body),
                transformToWebStream: () =>
                  Readable.toWeb(Readable.from([found.body])) as unknown as ReadableStream<Uint8Array>,
              },
            };
          }
          if (command.type === "delete") {
            store.delete(key);
            return {};
          }
          throw new Error("Unknown command");
        }
      }

      vi.doMock("@aws-sdk/client-s3", () => ({
        S3Client: MockS3Client,
        PutObjectCommand: class {
          type = "put";
          constructor(public input: Record<string, unknown>) {}
        },
        GetObjectCommand: class {
          type = "get";
          constructor(public input: Record<string, unknown>) {}
        },
        DeleteObjectCommand: class {
          type = "delete";
          constructor(public input: Record<string, unknown>) {}
        },
      }));

      vi.resetModules();
      const { getStorageAdapter: getAdapterFresh, StorageNotFoundError: NotFoundFresh } =
        await import("@/lib/storage");

      process.env.STORAGE_PROVIDER = "r2";
      process.env.R2_BUCKET = "abnoub-files";
      process.env.S3_ENDPOINT = "https://acc123.r2.cloudflarestorage.com";
      process.env.AWS_ACCESS_KEY_ID = "ak-test";
      process.env.AWS_SECRET_ACCESS_KEY = "sk-test";
      process.env.S3_KEY_PREFIX = "/prod-uploads/";
      process.env.S3_FORCE_PATH_STYLE = "true";

      const adapter = await getAdapterFresh();
      expect(adapter.provider).toBe("r2");
      expect(capturedConfigs[0]).toMatchObject({
        region: "auto",
        endpoint: "https://acc123.r2.cloudflarestorage.com",
        forcePathStyle: true,
        credentials: { accessKeyId: "ak-test", secretAccessKey: "sk-test" },
      });

      const body = Buffer.from("%PDF-1.7\nstream-check");
      await adapter.putObject({ key: "item.pdf", body, contentType: "application/pdf" });
      expect(store.has("prod-uploads/item.pdf")).toBe(true);
      expect(store.get("prod-uploads/item.pdf")?.contentType).toBe("application/pdf");

      const got = await adapter.getObject("item.pdf");
      expect(got.equals(body)).toBe(true);

      const streamed = await drainWebStream(await adapter.getObjectStream("item.pdf"));
      expect(streamed.equals(body)).toBe(true);

      await adapter.deleteObject("item.pdf");
      expect(store.has("prod-uploads/item.pdf")).toBe(false);

      await expect(adapter.getObject("item.pdf")).rejects.toThrow(NotFoundFresh);
      await expect(adapter.getObjectStream("item.pdf")).rejects.toThrow(NotFoundFresh);
    });
  });

  describe("GCS adapter (mocked @google-cloud/storage)", () => {
    it("supports raw & base64 GCS_SERVICE_ACCOUNT_JSON, operations, and 404 mapping", async () => {
      const store = new Map<string, Buffer>();
      const capturedStorageOpts: Record<string, unknown>[] = [];

      class MockStorage {
        constructor(opts: Record<string, unknown> = {}) {
          capturedStorageOpts.push(opts);
        }
        bucket(bucketName: string) {
          expect(bucketName).toBe("abnoub-gcs");
          return {
            file: (fullKey: string) => ({
              save: async (buf: Buffer) => {
                store.set(fullKey, Buffer.from(buf));
              },
              download: async () => {
                const found = store.get(fullKey);
                if (!found) {
                  throw Object.assign(new Error("Not Found"), { code: 404 });
                }
                return [found] as [Buffer];
              },
              exists: async () => [store.has(fullKey)] as [boolean],
              createReadStream: () => {
                const found = store.get(fullKey);
                return Readable.from(found ? [found] : []);
              },
              delete: async () => {
                store.delete(fullKey);
              },
            }),
          };
        }
      }

      vi.doMock("@google-cloud/storage", () => ({
        Storage: MockStorage,
      }));

      vi.resetModules();
      const { getStorageAdapter: getAdapterFresh, StorageNotFoundError: NotFoundFresh } =
        await import("@/lib/storage");

      const saPayload = {
        project_id: "abnoub-proj",
        client_email: "svc@abnoub-proj.iam.gserviceaccount.com",
        private_key: "-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----\n",
      };

      process.env.STORAGE_PROVIDER = "gcs";
      process.env.GCS_BUCKET = "abnoub-gcs";
      process.env.GCS_KEY_PREFIX = "archive";
      process.env.GCS_SERVICE_ACCOUNT_JSON = Buffer.from(JSON.stringify(saPayload)).toString("base64");
      process.env.VERCEL = "1";

      const adapter = await getAdapterFresh();
      expect(adapter.provider).toBe("gcs");
      expect(capturedStorageOpts[0]).toMatchObject({
        projectId: "abnoub-proj",
        credentials: saPayload,
      });

      const body = Buffer.from("%PDF-1.4\ngcs-data");
      await adapter.putObject({ key: "letter.pdf", body, contentType: "application/pdf" });
      expect(store.has("archive/letter.pdf")).toBe(true);

      const got = await adapter.getObject("letter.pdf");
      expect(got.equals(body)).toBe(true);

      const streamed = await drainWebStream(await adapter.getObjectStream("letter.pdf"));
      expect(streamed.equals(body)).toBe(true);

      await adapter.deleteObject("letter.pdf");
      await expect(adapter.getObject("letter.pdf")).rejects.toThrow(NotFoundFresh);
      await expect(adapter.getObjectStream("letter.pdf")).rejects.toThrow(NotFoundFresh);

      // Raw JSON also works
      process.env.GCS_SERVICE_ACCOUNT_JSON = JSON.stringify(saPayload);
      const adapter2 = await getAdapterFresh();
      expect(adapter2.provider).toBe("gcs");
      expect(capturedStorageOpts[1]).toMatchObject({
        projectId: "abnoub-proj",
        credentials: saPayload,
      });
    });
  });

  describe("files.ts integration & Vercel 4 MB cap", () => {
    it("detects allowed magic bytes and enforces Vercel 4 MB ceiling", () => {
      expect(detectAllowedMime(Buffer.from("%PDF-1.4\n"))).toBe("application/pdf");
      expect(detectAllowedMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]))).toBe("image/jpeg");
      expect(
        detectAllowedMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
      ).toBe("image/png");
      expect(detectAllowedMime(Buffer.from("plain text"))).toBeNull();

      expect(getMaxUploadBytes()).toBe(MAX_UPLOAD_BYTES);
      process.env.VERCEL = "1";
      expect(getMaxUploadBytes()).toBe(VERCEL_MAX_UPLOAD_BYTES);
    });

    it("saveValidatedUpload, readStoredFile, readStoredFileStream, and deleteStoredFile work end-to-end", async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "abnoub-files-"));
      tempDirs.push(tmpDir);
      process.env.UPLOADS_DIR = tmpDir;

      const pdfBuffer = Buffer.from("%PDF-1.5\n%test-content\n%%EOF");
      const saved = await saveValidatedUpload(pdfBuffer);
      expect(saved.mime).toBe("application/pdf");
      expect(saved.size).toBe(pdfBuffer.length);
      expect(saved.storageKey).toMatch(/\.pdf$/);
      expect(saved.sha256).toHaveLength(64);

      const readBack = await readStoredFile(saved.storageKey);
      expect(readBack.equals(pdfBuffer)).toBe(true);

      const streamed = await drainWebStream(await readStoredFileStream(saved.storageKey));
      expect(streamed.equals(pdfBuffer)).toBe(true);

      await deleteStoredFile(saved.storageKey);
      await expect(readStoredFile(saved.storageKey)).rejects.toThrow(StorageNotFoundError);
    });

    it("rejects empty, unsupported, and >4MB files when VERCEL=1", async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "abnoub-cap-"));
      tempDirs.push(tmpDir);
      process.env.UPLOADS_DIR = tmpDir;
      process.env.STORAGE_PROVIDER = "local";
      process.env.VERCEL = "1";

      await expect(saveValidatedUpload(Buffer.alloc(0))).rejects.toThrow("الملف فارغ");
      await expect(saveValidatedUpload(Buffer.from("not a pdf or image"))).rejects.toThrow(
        "نوع الملف غير مدعوم",
      );

      const oversized = Buffer.alloc(VERCEL_MAX_UPLOAD_BYTES + 1);
      oversized.write("%PDF-1.4");
      await expect(saveValidatedUpload(oversized)).rejects.toThrow("4 ميجابايت");
    });
  });
});
