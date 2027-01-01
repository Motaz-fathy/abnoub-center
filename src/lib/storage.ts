import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

export type StorageProvider = "s3" | "r2" | "gcs" | "supabase" | "local";

export interface StorageAdapter {
  readonly provider: StorageProvider;
  putObject(params: { key: string; body: Buffer; contentType: string }): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  getObjectStream(key: string): Promise<ReadableStream<Uint8Array>>;
  deleteObject(key: string): Promise<void>;
}

export class StorageNotFoundError extends Error {
  readonly key: string;

  constructor(key: string, message = "الملف غير موجود في التخزين") {
    super(message);
    this.name = "StorageNotFoundError";
    this.key = key;
  }
}

export class StorageConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageConfigError";
  }
}

const VALID_PROVIDERS = new Set<StorageProvider>(["s3", "r2", "gcs", "supabase", "local"]);

export function resolveStorageProvider(): StorageProvider {
  const explicit = process.env.STORAGE_PROVIDER?.trim().toLowerCase();
  if (explicit) {
    if (VALID_PROVIDERS.has(explicit as StorageProvider)) {
      return explicit as StorageProvider;
    }
    throw new StorageConfigError(`مزود التخزين غير مدعوم: ${explicit}`);
  }

  if (process.env.S3_BUCKET?.trim()) {
    return "s3";
  }
  if (process.env.R2_BUCKET?.trim()) {
    return "r2";
  }
  if (process.env.GCS_BUCKET?.trim()) {
    return "gcs";
  }
  if (
    process.env.SUPABASE_URL?.trim() &&
    process.env.SUPABASE_STORAGE_BUCKET?.trim() &&
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  ) {
    return "supabase";
  }
  if (process.env.VERCEL === "1") {
    throw new StorageConfigError("إعدادات التخزين السحابي مفقودة في بيئة Vercel");
  }
  return "local";
}

export function sanitizeStorageKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed || trimmed.includes("\0") || trimmed.includes("\\") || trimmed.includes(":")) {
    throw new StorageConfigError("مفتاح التخزين غير صالح");
  }
  if (trimmed.startsWith("/")) {
    throw new StorageConfigError("مفتاح التخزين غير صالح");
  }
  const segments = trimmed.split("/");
  if (segments.some((seg) => seg === "" || seg === "." || seg === "..")) {
    throw new StorageConfigError("مفتاح التخزين يحتوي على مسار غير مسموح به");
  }
  return segments.join("/");
}

function normalizeKeyPrefix(rawPrefix?: string): string {
  const trimmed = rawPrefix?.trim();
  if (!trimmed) return "";
  const stripped = trimmed.replace(/^\/+|\/+$/g, "");
  if (!stripped) return "";
  const safePrefix = sanitizeStorageKey(stripped);
  return `${safePrefix}/`;
}

function resolveLocalUploadsDir(): string {
  const configured = process.env.UPLOADS_DIR;
  if (configured && !(process.platform === "win32" && configured.startsWith("/"))) {
    return path.resolve(configured);
  }
  return path.resolve(process.cwd(), "data", "uploads");
}

function isFsNotFound(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "ENOENT"
  );
}

function isS3NotFound(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    e.name === "NoSuchKey" ||
    e.name === "NotFound" ||
    e.Code === "NoSuchKey" ||
    e.$metadata?.httpStatusCode === 404
  );
}

function isGcsNotFound(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as {
    code?: number | string;
    status?: number;
    errors?: { reason?: string }[];
  };
  return (
    e.code === 404 ||
    e.code === "404" ||
    e.status === 404 ||
    e.errors?.some((item) => item.reason === "notFound") === true
  );
}

function nodeReadableToWebStream(stream: Readable): ReadableStream<Uint8Array> {
  return Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;
}

async function readAllBytes(body: unknown): Promise<Buffer> {
  if (!body || typeof body !== "object") {
    throw new Error("استجابة فارغة من خدمة التخزين");
  }
  const maybeByteBody = body as {
    transformToByteArray?: () => Promise<Uint8Array>;
  };
  if (typeof maybeByteBody.transformToByteArray === "function") {
    return Buffer.from(await maybeByteBody.transformToByteArray());
  }
  if (body instanceof Readable || Symbol.asyncIterator in body) {
    const chunks: Buffer[] = [];
    for await (const chunk of body as AsyncIterable<Uint8Array | Buffer | string>) {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
  throw new Error("تعذر قراءة بيانات الملف من التخزين");
}

function bodyToWebStream(body: unknown): ReadableStream<Uint8Array> {
  if (!body || typeof body !== "object") {
    throw new Error("استجابة فارغة من خدمة التخزين");
  }
  const maybeStreamBody = body as {
    transformToWebStream?: () => ReadableStream<Uint8Array>;
  };
  if (typeof maybeStreamBody.transformToWebStream === "function") {
    return maybeStreamBody.transformToWebStream();
  }
  if (body instanceof ReadableStream) {
    return body as ReadableStream<Uint8Array>;
  }
  if (body instanceof Readable) {
    return nodeReadableToWebStream(body);
  }
  if (Symbol.asyncIterator in body) {
    const iterator = (body as AsyncIterable<Uint8Array>)[Symbol.asyncIterator]();
    return new ReadableStream<Uint8Array>({
      async pull(controller) {
        const { value, done } = await iterator.next();
        if (done) {
          controller.close();
        } else {
          controller.enqueue(value instanceof Uint8Array ? value : new Uint8Array(value));
        }
      },
      async cancel() {
        await iterator.return?.();
      },
    });
  }
  throw new Error("تعذر بث بيانات الملف من التخزين");
}

function createLocalStorageAdapter(): StorageAdapter {
  function resolveSafePath(key: string): { safeKey: string; fullPath: string } {
    const safeKey = sanitizeStorageKey(key);
    const baseDir = resolveLocalUploadsDir();
    const fullPath = path.resolve(baseDir, safeKey);
    const rel = path.relative(baseDir, fullPath);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
      throw new StorageConfigError("مسار التخزين خارج المجلد المسموح به");
    }
    return { safeKey, fullPath };
  }

  return {
    provider: "local",
    async putObject({ key, body }) {
      const { fullPath } = resolveSafePath(key);
      await fsPromises.mkdir(path.dirname(fullPath), { recursive: true });
      await fsPromises.writeFile(/*turbopackIgnore: true*/ fullPath, body);
    },
    async getObject(key) {
      const { safeKey, fullPath } = resolveSafePath(key);
      try {
        return await fsPromises.readFile(/*turbopackIgnore: true*/ fullPath);
      } catch (err) {
        if (isFsNotFound(err)) {
          throw new StorageNotFoundError(safeKey);
        }
        throw err;
      }
    },
    async getObjectStream(key) {
      const { safeKey, fullPath } = resolveSafePath(key);
      try {
        await fsPromises.access(/*turbopackIgnore: true*/ fullPath);
      } catch (err) {
        if (isFsNotFound(err)) {
          throw new StorageNotFoundError(safeKey);
        }
        throw err;
      }
      return nodeReadableToWebStream(fs.createReadStream(/*turbopackIgnore: true*/ fullPath));
    },
    async deleteObject(key) {
      const { fullPath } = resolveSafePath(key);
      try {
        await fsPromises.unlink(/*turbopackIgnore: true*/ fullPath);
      } catch (err) {
        if (!isFsNotFound(err)) {
          throw err;
        }
      }
    },
  };
}

async function createS3StorageAdapter(provider: "s3" | "r2"): Promise<StorageAdapter> {
  const bucket = process.env.S3_BUCKET?.trim() || process.env.R2_BUCKET?.trim();
  if (!bucket) {
    throw new StorageConfigError("اسم حاوية التخزين (S3_BUCKET / R2_BUCKET) مفقود");
  }

  const accessKeyId =
    process.env.S3_ACCESS_KEY_ID?.trim() || process.env.AWS_ACCESS_KEY_ID?.trim();
  const secretAccessKey =
    process.env.S3_SECRET_ACCESS_KEY?.trim() || process.env.AWS_SECRET_ACCESS_KEY?.trim();

  if (!accessKeyId || !secretAccessKey) {
    throw new StorageConfigError(
      "بيانات اعتماد التخزين (S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY) مفقودة",
    );
  }

  const endpoint = process.env.S3_ENDPOINT?.trim();
  if (provider === "r2" && !endpoint) {
    throw new StorageConfigError("عنوان نقطة نهاية Cloudflare R2 (S3_ENDPOINT) مفقود");
  }

  const region = process.env.S3_REGION?.trim() || "auto";
  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE === "true";
  const keyPrefix = normalizeKeyPrefix(process.env.S3_KEY_PREFIX);

  const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = await import(
    "@aws-sdk/client-s3"
  );

  const client = new S3Client({
    region,
    ...(endpoint ? { endpoint } : {}),
    ...(forcePathStyle ? { forcePathStyle: true } : {}),
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  function formatObjectKey(key: string): { safeKey: string; fullKey: string } {
    const safeKey = sanitizeStorageKey(key);
    return { safeKey, fullKey: `${keyPrefix}${safeKey}` };
  }

  return {
    provider,
    async putObject({ key, body, contentType }) {
      const { fullKey } = formatObjectKey(key);
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: fullKey,
          Body: body,
          ContentType: contentType,
        }),
      );
    },
    async getObject(key) {
      const { safeKey, fullKey } = formatObjectKey(key);
      try {
        const res = await client.send(
          new GetObjectCommand({
            Bucket: bucket,
            Key: fullKey,
          }),
        );
        if (!res.Body) {
          throw new StorageNotFoundError(safeKey);
        }
        return await readAllBytes(res.Body);
      } catch (err) {
        if (err instanceof StorageNotFoundError) throw err;
        if (isS3NotFound(err)) {
          throw new StorageNotFoundError(safeKey);
        }
        throw err;
      }
    },
    async getObjectStream(key) {
      const { safeKey, fullKey } = formatObjectKey(key);
      try {
        const res = await client.send(
          new GetObjectCommand({
            Bucket: bucket,
            Key: fullKey,
          }),
        );
        if (!res.Body) {
          throw new StorageNotFoundError(safeKey);
        }
        return bodyToWebStream(res.Body);
      } catch (err) {
        if (err instanceof StorageNotFoundError) throw err;
        if (isS3NotFound(err)) {
          throw new StorageNotFoundError(safeKey);
        }
        throw err;
      }
    },
    async deleteObject(key) {
      const { fullKey } = formatObjectKey(key);
      try {
        await client.send(
          new DeleteObjectCommand({
            Bucket: bucket,
            Key: fullKey,
          }),
        );
      } catch (err) {
        if (!isS3NotFound(err)) {
          throw err;
        }
      }
    },
  };
}

function parseGcsServiceAccount(raw: string): Record<string, unknown> & {
  client_email?: string;
  private_key?: string;
  project_id?: string;
} {
  try {
    const jsonText = raw.startsWith("{")
      ? raw
      : Buffer.from(raw, "base64").toString("utf8");
    const parsed = JSON.parse(jsonText) as unknown;
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed) ||
      typeof (parsed as { client_email?: unknown }).client_email !== "string" ||
      typeof (parsed as { private_key?: unknown }).private_key !== "string"
    ) {
      throw new Error("Invalid service account payload");
    }
    return parsed as Record<string, unknown> & {
      client_email?: string;
      private_key?: string;
      project_id?: string;
    };
  } catch {
    throw new StorageConfigError("صيغة بيانات اعتماد Google Cloud Storage (GCS_SERVICE_ACCOUNT_JSON) غير صالحة");
  }
}

async function createGcsStorageAdapter(): Promise<StorageAdapter> {
  const bucketName = process.env.GCS_BUCKET?.trim();
  if (!bucketName) {
    throw new StorageConfigError("اسم حاوية Google Cloud Storage (GCS_BUCKET) مفقود");
  }

  const rawServiceAccount = process.env.GCS_SERVICE_ACCOUNT_JSON?.trim();
  const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();

  if (process.env.VERCEL === "1" && !rawServiceAccount && !credentialsPath) {
    throw new StorageConfigError(
      "بيانات اعتماد Google Cloud Storage (GCS_SERVICE_ACCOUNT_JSON) مفقودة في بيئة Vercel",
    );
  }

  const credentials = rawServiceAccount ? parseGcsServiceAccount(rawServiceAccount) : undefined;
  const keyPrefix = normalizeKeyPrefix(process.env.GCS_KEY_PREFIX);

  const { Storage } = await import("@google-cloud/storage");

  const storage = new Storage(
    credentials
      ? {
          credentials,
          ...(typeof credentials.project_id === "string"
            ? { projectId: credentials.project_id }
            : {}),
        }
      : {},
  );
  const bucket = storage.bucket(bucketName);

  function formatObjectKey(key: string): { safeKey: string; fullKey: string } {
    const safeKey = sanitizeStorageKey(key);
    return { safeKey, fullKey: `${keyPrefix}${safeKey}` };
  }

  return {
    provider: "gcs",
    async putObject({ key, body, contentType }) {
      const { fullKey } = formatObjectKey(key);
      await bucket.file(fullKey).save(body, {
        contentType,
        resumable: false,
      });
    },
    async getObject(key) {
      const { safeKey, fullKey } = formatObjectKey(key);
      try {
        const [contents] = await bucket.file(fullKey).download();
        return contents;
      } catch (err) {
        if (isGcsNotFound(err)) {
          throw new StorageNotFoundError(safeKey);
        }
        throw err;
      }
    },
    async getObjectStream(key) {
      const { safeKey, fullKey } = formatObjectKey(key);
      const file = bucket.file(fullKey);
      const [exists] = await file.exists();
      if (!exists) {
        throw new StorageNotFoundError(safeKey);
      }
      return nodeReadableToWebStream(file.createReadStream());
    },
    async deleteObject(key) {
      const { fullKey } = formatObjectKey(key);
      await bucket.file(fullKey).delete({ ignoreNotFound: true });
    },
  };
}

function createSupabaseStorageAdapter(): StorageAdapter {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  if (!rawUrl) {
    throw new StorageConfigError("عنوان مشروع Supabase (SUPABASE_URL) مفقود");
  }
  const baseUrl = rawUrl.replace(/\/+$/, "");
  try {
    new URL(baseUrl);
  } catch {
    throw new StorageConfigError("صيغة عنوان Supabase (SUPABASE_URL) غير صالحة");
  }

  const rawServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!rawServiceRoleKey) {
    throw new StorageConfigError("مفتاح خدمة Supabase (SUPABASE_SERVICE_ROLE_KEY) مفقود");
  }
  const serviceRoleKey: string = rawServiceRoleKey;

  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim();
  if (!bucket) {
    throw new StorageConfigError("اسم حاوية Supabase Storage (SUPABASE_STORAGE_BUCKET) مفقود");
  }

  const keyPrefix = normalizeKeyPrefix(process.env.SUPABASE_KEY_PREFIX);
  const encodedBucket = encodeURIComponent(bucket);

  function formatObjectKey(key: string): {
    safeKey: string;
    fullKey: string;
    encodedKey: string;
  } {
    const safeKey = sanitizeStorageKey(key);
    const fullKey = `${keyPrefix}${safeKey}`;
    const encodedKey = fullKey.split("/").map(encodeURIComponent).join("/");
    return { safeKey, fullKey, encodedKey };
  }

  async function isSupabaseNotFoundResponse(res: Response): Promise<boolean> {
    if (res.status === 404) return true;
    if (res.status === 400) {
      const bodyText = await res.text().catch(() => "");
      return (
        bodyText.includes("not_found") ||
        bodyText.includes('"404"') ||
        bodyText.includes("Object not found")
      );
    }
    return false;
  }

  async function fetchSupabaseStream(
    safeKey: string,
    encodedKey: string,
  ): Promise<ReadableStream<Uint8Array>> {
    const res = await fetch(
      `${baseUrl}/storage/v1/object/authenticated/${encodedBucket}/${encodedKey}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
        },
      },
    );

    if (await isSupabaseNotFoundResponse(res)) {
      throw new StorageNotFoundError(safeKey);
    }
    if (!res.ok || !res.body) {
      throw new Error(`تعذر قراءة الملف من Supabase Storage (${res.status})`);
    }
    return res.body;
  }

  return {
    provider: "supabase",
    async putObject({ key, body, contentType }) {
      const { encodedKey } = formatObjectKey(key);
      const res = await fetch(`${baseUrl}/storage/v1/object/${encodedBucket}/${encodedKey}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
          "Content-Type": contentType,
          "x-upsert": "true",
        },
        body: new Uint8Array(body),
      });
      if (!res.ok) {
        throw new Error(`تعذر رفع الملف إلى Supabase Storage (${res.status})`);
      }
    },
    async getObject(key) {
      const { safeKey, encodedKey } = formatObjectKey(key);
      const stream = await fetchSupabaseStream(safeKey, encodedKey);
      const reader = stream.getReader();
      const chunks: Buffer[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(Buffer.from(value));
      }
      return Buffer.concat(chunks);
    },
    async getObjectStream(key) {
      const { safeKey, encodedKey } = formatObjectKey(key);
      return fetchSupabaseStream(safeKey, encodedKey);
    },
    async deleteObject(key) {
      const { fullKey } = formatObjectKey(key);
      const res = await fetch(`${baseUrl}/storage/v1/object/${encodedBucket}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prefixes: [fullKey] }),
      });
      if (res.ok) return;
      if (await isSupabaseNotFoundResponse(res)) {
        return;
      }
      throw new Error(`تعذر حذف الملف من Supabase Storage (${res.status})`);
    },
  };
}

export async function getStorageAdapter(): Promise<StorageAdapter> {
  const provider = resolveStorageProvider();
  if (provider === "local") {
    return createLocalStorageAdapter();
  }
  if (provider === "s3" || provider === "r2") {
    return createS3StorageAdapter(provider);
  }
  if (provider === "supabase") {
    return createSupabaseStorageAdapter();
  }
  return createGcsStorageAdapter();
}
