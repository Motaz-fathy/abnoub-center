import crypto from "node:crypto";
import path from "node:path";
import { getStorageAdapter } from "@/lib/storage";

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB
export const VERCEL_MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel Serverless cap)

export function getMaxUploadBytes(): number {
  return process.env.VERCEL === "1" ? VERCEL_MAX_UPLOAD_BYTES : MAX_UPLOAD_BYTES;
}

export type AllowedMime = "application/pdf" | "image/jpeg" | "image/png";

/**
 * Validates file content by inspecting magic bytes rather than trusting
 * the client-supplied MIME type or file extension.
 */
export function detectAllowedMime(buffer: Buffer): AllowedMime | null {
  if (buffer.length < 8) return null;
  // PDF: %PDF-
  if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
    return "application/pdf";
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  return null;
}

export function getUploadsDir(): string {
  const configured = process.env.UPLOADS_DIR;
  if (configured && !(process.platform === "win32" && configured.startsWith("/"))) {
    return path.resolve(configured);
  }
  return path.resolve(process.cwd(), "data", "uploads");
}

export async function saveValidatedUpload(buffer: Buffer): Promise<{
  storageKey: string;
  mime: AllowedMime;
  size: number;
  sha256: string;
}> {
  if (buffer.length === 0) {
    throw new Error("الملف فارغ");
  }
  const maxBytes = getMaxUploadBytes();
  if (buffer.length > maxBytes) {
    throw new Error(
      process.env.VERCEL === "1"
        ? "حجم الملف يتجاوز الحد الأقصى المسموح به (4 ميجابايت على الاستضافة السحابية)"
        : "حجم الملف يتجاوز الحد الأقصى المسموح به (20 ميجابايت)",
    );
  }
  const mime = detectAllowedMime(buffer);
  if (!mime) {
    throw new Error("نوع الملف غير مدعوم — يُسمح فقط بملفات PDF وJPG وPNG");
  }

  const ext = mime === "application/pdf" ? "pdf" : mime === "image/jpeg" ? "jpg" : "png";
  const storageKey = `${crypto.randomUUID()}.${ext}`;
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  const adapter = await getStorageAdapter();
  await adapter.putObject({
    key: storageKey,
    body: buffer,
    contentType: mime,
  });

  return { storageKey, mime, size: buffer.length, sha256 };
}

export async function readStoredFile(storageKey: string): Promise<Buffer> {
  const adapter = await getStorageAdapter();
  return adapter.getObject(storageKey);
}

export async function readStoredFileStream(storageKey: string): Promise<ReadableStream<Uint8Array>> {
  const adapter = await getStorageAdapter();
  return adapter.getObjectStream(storageKey);
}

export async function deleteStoredFile(storageKey: string): Promise<void> {
  const adapter = await getStorageAdapter();
  await adapter.deleteObject(storageKey);
}
