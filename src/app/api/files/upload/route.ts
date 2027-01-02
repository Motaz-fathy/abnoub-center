import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { boardMeetings, files, members } from "@/db/schema";
import { assertSameOrigin, getCurrentSession, getRequestMeta } from "@/lib/auth";
import { deleteStoredFile, getMaxUploadBytes, saveValidatedUpload } from "@/lib/files";
import { StorageConfigError } from "@/lib/storage";
import { writeAuditLog } from "@/lib/audit";

const ALLOWED_DOC_KINDS = new Set([
  "NATIONAL_ID_CARD",
  "PERSONAL_PHOTO",
  "BIRTH_CERTIFICATE",
  "GUARDIAN_ID_CARD",
  "LETTER_PAGE",
  "ATTACHMENT",
  "MEETING_MINUTES",
  "RECEIPT_SCAN",
  "VOUCHER_ATTACHMENT",
  "OTHER",
]);

export async function POST(req: Request) {
  try {
    await assertSameOrigin();
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: "يرجى تسجيل الدخول" }, { status: 401 });
    }
    if (session.user.mustChangePassword) {
      return NextResponse.json({ ok: false, error: "يجب تغيير كلمة المرور أولاً" }, { status: 403 });
    }
    const formData = await req.formData();
    const file = formData.get("file");
    const entityType = String(formData.get("entityType") ?? "");
    const entityId = String(formData.get("entityId") ?? "");
    const documentKind = String(formData.get("documentKind") ?? "OTHER");

    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "لم يتم اختيار ملف" }, { status: 400 });
    }
    if (
      (entityType !== "MEMBER" &&
        entityType !== "CORRESPONDENCE" &&
        entityType !== "MEETING" &&
        entityType !== "RECEIPT" &&
        entityType !== "VOUCHER") ||
      !/^[0-9a-f-]{36}$/i.test(entityId)
    ) {
      return NextResponse.json({ ok: false, error: "بيانات الكيان غير صالحة" }, { status: 400 });
    }

    const canUploadMember =
      entityType === "MEMBER" &&
      (session.permissions.has("members.member.create") ||
        session.permissions.has("members.member.edit"));
    const canUploadArchive =
      entityType === "CORRESPONDENCE" &&
      (session.permissions.has("archive.letter.register") ||
        session.permissions.has("archive.letter.follow") ||
        session.permissions.has("archive.letter.assign"));
    const canUploadMeeting =
      entityType === "MEETING" && session.permissions.has("work.meeting.manage");
    const canUploadReceipt =
      entityType === "RECEIPT" && session.permissions.has("finance.receipt.create");
    const canUploadVoucher =
      entityType === "VOUCHER" && session.permissions.has("finance.voucher.create");

    if (
      !canUploadMember &&
      !canUploadArchive &&
      !canUploadMeeting &&
      !canUploadReceipt &&
      !canUploadVoucher
    ) {
      return NextResponse.json({ ok: false, error: "ليس لديك صلاحية رفع المرفقات" }, { status: 403 });
    }

    if (!ALLOWED_DOC_KINDS.has(documentKind)) {
      return NextResponse.json({ ok: false, error: "نوع المستند غير صالح" }, { status: 400 });
    }

    const maxBytes = getMaxUploadBytes();
    if (file.size === 0) {
      return NextResponse.json({ ok: false, error: "الملف فارغ" }, { status: 400 });
    }
    if (file.size > maxBytes) {
      return NextResponse.json(
        {
          ok: false,
          error:
            process.env.VERCEL === "1"
              ? "حجم الملف يتجاوز الحد الأقصى المسموح به (4 ميجابايت على الاستضافة السحابية)"
              : "حجم الملف يتجاوز الحد الأقصى المسموح به (20 ميجابايت)",
        },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await saveValidatedUpload(buffer);
    const { ip } = await getRequestMeta();

    let record;
    try {
      record = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(files)
          .values({
            originalName: file.name.slice(0, 200),
            storageKey: saved.storageKey,
            mime: saved.mime,
            size: saved.size,
            sha256: saved.sha256,
            entityType,
            entityId,
            documentKind,
            createdById: session.user.id,
          })
          .returning();

        if (entityType === "MEMBER" && documentKind === "PERSONAL_PHOTO") {
          await tx
            .update(members)
            .set({ photoFileId: inserted.id, updatedAt: new Date() })
            .where(eq(members.id, entityId));
        }

        if (entityType === "MEETING" && documentKind === "MEETING_MINUTES") {
          await tx
            .update(boardMeetings)
            .set({ minutesFileId: inserted.id, updatedAt: new Date() })
            .where(eq(boardMeetings.id, entityId));
        }

        await writeAuditLog(tx, {
          userId: session.user.id,
          action: "FILE_UPLOADED",
          entityType,
          entityId,
          scope:
            entityType === "CORRESPONDENCE"
              ? "ARCHIVE"
              : entityType === "MEETING"
                ? "WORK"
                : entityType === "RECEIPT" || entityType === "VOUCHER"
                  ? "FINANCE"
                  : "MEMBERS",
          after: {
            fileId: inserted.id,
            documentKind,
            originalName: inserted.originalName,
            mime: inserted.mime,
            size: inserted.size,
          },
          ip,
        });

        return inserted;
      });
    } catch (dbErr) {
      await deleteStoredFile(saved.storageKey).catch(() => {});
      throw dbErr;
    }

    return NextResponse.json({ ok: true, data: record }, { status: 201 });
  } catch (err) {
    if (err instanceof StorageConfigError) {
      return NextResponse.json(
        { ok: false, error: "خدمة التخزين غير مهيأة بشكل صحيح" },
        { status: 503 },
      );
    }
    const message =
      err instanceof Error &&
      (err.message.includes("الملف") || err.message.includes("طلب غير موثوق"))
        ? err.message
        : "تعذر رفع الملف";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
