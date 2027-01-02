import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { correspondences, files, referrals } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { readStoredFileStream } from "@/lib/files";
import { StorageNotFoundError } from "@/lib/storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
  if (session.user.mustChangePassword) {
    return NextResponse.json({ error: "يجب تغيير كلمة المرور أولاً" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "معرّف غير صالح" }, { status: 400 });
  }

  const [record] = await db.select().from(files).where(eq(files.id, id));
  if (!record) {
    return NextResponse.json({ error: "الملف غير موجود" }, { status: 404 });
  }

  if (record.entityType === "MEMBER" && !session.permissions.has("members.member.view")) {
    return NextResponse.json({ error: "ليس لديك صلاحية عرض هذا الملف" }, { status: 403 });
  }

  if (record.entityType === "MEETING" && !session.permissions.has("work.meeting.view")) {
    return NextResponse.json({ error: "ليس لديك صلاحية عرض محضر الاجتماع" }, { status: 403 });
  }

  if (record.entityType === "RECEIPT" && !session.permissions.has("finance.receipt.view")) {
    return NextResponse.json({ error: "ليس لديك صلاحية عرض مرفق الإيصال" }, { status: 403 });
  }

  if (record.entityType === "VOUCHER" && !session.permissions.has("finance.voucher.view")) {
    return NextResponse.json({ error: "ليس لديك صلاحية عرض مرفق إذن الصرف" }, { status: 403 });
  }

  if (record.entityType === "CORRESPONDENCE") {
    if (!session.permissions.has("archive.letter.view")) {
      return NextResponse.json({ error: "ليس لديك صلاحية عرض هذا الملف" }, { status: 403 });
    }
    const [letter] = await db
      .select({
        confidentiality: correspondences.confidentiality,
        createdById: correspondences.createdById,
      })
      .from(correspondences)
      .where(eq(correspondences.id, record.entityId));

    if (letter && letter.confidentiality === "CONFIDENTIAL") {
      const privileged = session.roleKeys.some((r) =>
        ["CHAIRMAN", "VICE_CHAIRMAN", "EXECUTIVE_DIRECTOR", "AUDITOR"].includes(r),
      );
      if (!privileged && letter.createdById !== session.user.id) {
        const [ref] = await db
          .select({ id: referrals.id })
          .from(referrals)
          .where(
            and(
              eq(referrals.correspondenceId, record.entityId),
              eq(referrals.toUserId, session.user.id),
            ),
          );
        if (!ref) {
          return NextResponse.json({ error: "مراسلة سرية — غير مصرح بالاطلاع" }, { status: 403 });
        }
      }
    }
  }

  try {
    const stream = await readStoredFileStream(record.storageKey);
    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": record.mime,
        "Content-Disposition": `inline; filename="${encodeURIComponent(record.originalName)}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof StorageNotFoundError) {
      return NextResponse.json({ error: "الملف غير موجود في التخزين" }, { status: 404 });
    }
    return NextResponse.json({ error: "تعذر قراءة الملف من التخزين" }, { status: 503 });
  }
}
