"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { correspondences, parties, referrals, settings } from "@/db/schema";
import { BusinessRuleError, createAuthorizedAction } from "@/lib/action-wrapper";
import { normalizeArabic } from "@/lib/arabic";
import { nextDocumentNumber } from "@/lib/numbering";
import { assertNotSelfApproval } from "@/lib/permissions";
import {
  canTransitionIncoming,
  canTransitionOutgoing,
  getArchiveNumberingYear,
  type ArchiveNumberingMode,
} from "@/modules/archive/policies/archive-policy";
import {
  annotateCorrespondenceSchema,
  approveOutgoingSchema,
  cancelCorrespondenceSchema,
  closeCorrespondenceSchema,
  completeReferralSchema,
  createCorrespondenceSchema,
  createPartySchema,
  markOutgoingSentSchema,
  referCorrespondenceSchema,
  startCorrespondenceSchema,
  togglePartyActiveSchema,
} from "@/modules/archive/schemas/archive-schemas";

export const createPartyAction = createAuthorizedAction({
  permission: "archive.letter.register",
  schema: createPartySchema,
  handler: async ({ input, session, tx, audit }) => {
    const [dup] = await tx
      .select({ id: parties.id })
      .from(parties)
      .where(eq(parties.name, input.name));
    if (dup) throw new BusinessRuleError("اسم الجهة مسجّل بالفعل");

    const [created] = await tx
      .insert(parties)
      .values({
        name: input.name,
        nameNormalized: normalizeArabic(input.name),
        type: input.type,
        phone: input.phone || null,
        address: input.address || null,
        isActive: true,
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "PARTY_CREATED",
      entityType: "Party",
      entityId: created.id,
      scope: "ARCHIVE",
      after: { name: created.name, type: created.type },
    });

    revalidatePath("/archive/parties");
    revalidatePath("/archive/new");
    return created;
  },
});

export const togglePartyActiveAction = createAuthorizedAction({
  permission: "archive.letter.register",
  schema: togglePartyActiveSchema,
  handler: async ({ input, tx, audit }) => {
    const [before] = await tx.select().from(parties).where(eq(parties.id, input.partyId));
    if (!before) throw new BusinessRuleError("الجهة غير موجودة");

    await tx
      .update(parties)
      .set({ isActive: input.isActive, updatedAt: new Date() })
      .where(eq(parties.id, input.partyId));

    await audit({
      action: input.isActive ? "PARTY_ACTIVATED" : "PARTY_DEACTIVATED",
      entityType: "Party",
      entityId: input.partyId,
      scope: "ARCHIVE",
      before: { isActive: before.isActive },
      after: { isActive: input.isActive, reason: input.reason },
    });

    revalidatePath("/archive/parties");
  },
});

export const createCorrespondenceAction = createAuthorizedAction({
  permission: "archive.letter.register",
  schema: createCorrespondenceSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [modeRow] = await tx
      .select({ value: settings.value })
      .from(settings)
      .where(eq(settings.key, "archive.numbering_mode"));

    const mode: ArchiveNumberingMode =
      modeRow?.value === "FISCAL_YEAR" ? "FISCAL_YEAR" : "CALENDAR_YEAR";
    const year = getArchiveNumberingYear(mode);

    const isIncoming = input.direction === "INCOMING";
    const number = await nextDocumentNumber(
      tx,
      isIncoming ? "ARCHIVE_INCOMING" : "ARCHIVE_OUTGOING",
      year,
      isIncoming ? "IN" : "OUT",
    );

    const initialStatus = isIncoming ? "REGISTERED" : "DRAFT";

    const [created] = await tx
      .insert(correspondences)
      .values({
        number,
        direction: input.direction,
        externalRef: input.externalRef || null,
        partyId: input.partyId,
        subject: input.subject,
        subjectNormalized: normalizeArabic(input.subject),
        summary: input.summary || null,
        docDate: input.docDate,
        priority: input.priority,
        confidentiality: input.confidentiality,
        dueAt: input.dueAt ? input.dueAt : null,
        status: initialStatus,
        replyToId: input.replyToId ? input.replyToId : null,
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: isIncoming ? "CORRESPONDENCE_INCOMING_REGISTERED" : "CORRESPONDENCE_OUTGOING_DRAFTED",
      entityType: "Correspondence",
      entityId: created.id,
      scope: "ARCHIVE",
      after: {
        number: created.number,
        direction: created.direction,
        subject: created.subject,
        status: created.status,
      },
    });

    revalidatePath("/archive");
    return { id: created.id, number: created.number };
  },
});

export const annotateCorrespondenceAction = createAuthorizedAction({
  permission: "archive.letter.annotate",
  schema: annotateCorrespondenceSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [letter] = await tx
      .select()
      .from(correspondences)
      .where(eq(correspondences.id, input.correspondenceId));
    if (!letter) throw new BusinessRuleError("المراسلة غير موجودة");
    if (letter.direction !== "INCOMING") {
      throw new BusinessRuleError("التأشير مخصص للمراسلات الواردة فقط");
    }
    if (!canTransitionIncoming(letter.status, "ANNOTATED") && letter.status !== "ANNOTATED") {
      throw new BusinessRuleError("لا يمكن التأشير على المراسلة في حالتها الحالية");
    }

    const updated = await tx
      .update(correspondences)
      .set({
        annotation: input.annotation,
        annotatedById: session.user.id,
        annotatedAt: new Date(),
        status: letter.status === "REGISTERED" ? "ANNOTATED" : letter.status,
        version: sql`${correspondences.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(correspondences.id, letter.id), eq(correspondences.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await audit({
      action: "CORRESPONDENCE_ANNOTATED",
      entityType: "Correspondence",
      entityId: letter.id,
      scope: "ARCHIVE",
      before: { status: letter.status, annotation: letter.annotation },
      after: { status: updated[0].status, annotation: input.annotation },
    });

    revalidatePath(`/archive/${letter.id}`);
    revalidatePath("/archive");
  },
});

export const referCorrespondenceAction = createAuthorizedAction({
  permission: "archive.letter.assign",
  schema: referCorrespondenceSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [letter] = await tx
      .select()
      .from(correspondences)
      .where(eq(correspondences.id, input.correspondenceId));
    if (!letter) throw new BusinessRuleError("المراسلة غير موجودة");
    if (letter.direction !== "INCOMING" || !canTransitionIncoming(letter.status, "REFERRED")) {
      throw new BusinessRuleError("لا يمكن إحالة هذه المراسلة في حالتها الحالية");
    }

    const updated = await tx
      .update(correspondences)
      .set({
        status: "REFERRED",
        dueAt: input.dueAt ? input.dueAt : letter.dueAt,
        version: sql`${correspondences.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(correspondences.id, letter.id), eq(correspondences.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    const [ref] = await tx
      .insert(referrals)
      .values({
        correspondenceId: letter.id,
        fromUserId: session.user.id,
        toUserId: input.toUserId,
        note: input.note,
        dueAt: input.dueAt ? input.dueAt : null,
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "CORRESPONDENCE_REFERRED",
      entityType: "Correspondence",
      entityId: letter.id,
      scope: "ARCHIVE",
      before: { status: letter.status },
      after: { status: "REFERRED", referralId: ref.id, toUserId: input.toUserId, note: input.note },
    });

    revalidatePath(`/archive/${letter.id}`);
    revalidatePath("/archive");
  },
});

export const startCorrespondenceAction = createAuthorizedAction({
  permission: "archive.letter.follow",
  schema: startCorrespondenceSchema,
  handler: async ({ input, tx, audit }) => {
    const [letter] = await tx
      .select()
      .from(correspondences)
      .where(eq(correspondences.id, input.correspondenceId));
    if (!letter) throw new BusinessRuleError("المراسلة غير موجودة");
    if (letter.direction !== "INCOMING" || !canTransitionIncoming(letter.status, "IN_PROGRESS")) {
      throw new BusinessRuleError("لا يمكن بدء التنفيذ للمراسلة في حالتها الحالية");
    }

    const updated = await tx
      .update(correspondences)
      .set({
        status: "IN_PROGRESS",
        version: sql`${correspondences.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(correspondences.id, letter.id), eq(correspondences.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await audit({
      action: "CORRESPONDENCE_STARTED",
      entityType: "Correspondence",
      entityId: letter.id,
      scope: "ARCHIVE",
      before: { status: letter.status },
      after: { status: "IN_PROGRESS" },
    });

    revalidatePath(`/archive/${letter.id}`);
    revalidatePath("/archive");
  },
});

export const completeReferralAction = createAuthorizedAction({
  permission: "archive.letter.view",
  schema: completeReferralSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [ref] = await tx.select().from(referrals).where(eq(referrals.id, input.referralId));
    if (!ref) throw new BusinessRuleError("الإحالة غير موجودة");
    if (ref.completedAt) throw new BusinessRuleError("تم إتمام هذه الإحالة بالفعل");

    const canComplete =
      ref.toUserId === session.user.id ||
      session.permissions.has("archive.letter.follow") ||
      session.permissions.has("archive.letter.assign");
    if (!canComplete) {
      throw new BusinessRuleError("يمكن إتمام الإحالة بواسطة المحال إليه أو موظف المتابعة فقط");
    }

    await tx
      .update(referrals)
      .set({
        completedAt: new Date(),
        completionNote: input.completionNote,
        updatedAt: new Date(),
      })
      .where(eq(referrals.id, ref.id));

    await audit({
      action: "REFERRAL_COMPLETED",
      entityType: "Correspondence",
      entityId: ref.correspondenceId,
      scope: "ARCHIVE",
      after: { referralId: ref.id, completionNote: input.completionNote },
    });

    revalidatePath(`/archive/${ref.correspondenceId}`);
  },
});

export const closeCorrespondenceAction = createAuthorizedAction({
  permission: "archive.letter.follow",
  schema: closeCorrespondenceSchema,
  handler: async ({ input, tx, audit }) => {
    const [letter] = await tx
      .select()
      .from(correspondences)
      .where(eq(correspondences.id, input.correspondenceId));
    if (!letter) throw new BusinessRuleError("المراسلة غير موجودة");
    if (letter.direction !== "INCOMING" || !canTransitionIncoming(letter.status, "CLOSED")) {
      throw new BusinessRuleError("لا يمكن إغلاق المراسلة في حالتها الحالية");
    }

    const updated = await tx
      .update(correspondences)
      .set({
        status: "CLOSED",
        statusReason: input.note,
        version: sql`${correspondences.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(correspondences.id, letter.id), eq(correspondences.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await audit({
      action: "CORRESPONDENCE_CLOSED",
      entityType: "Correspondence",
      entityId: letter.id,
      scope: "ARCHIVE",
      before: { status: letter.status },
      after: { status: "CLOSED", note: input.note },
    });

    revalidatePath(`/archive/${letter.id}`);
    revalidatePath("/archive");
  },
});

export const approveOutgoingAction = createAuthorizedAction({
  permission: "archive.letter.approve_outgoing",
  schema: approveOutgoingSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [letter] = await tx
      .select()
      .from(correspondences)
      .where(eq(correspondences.id, input.correspondenceId));
    if (!letter) throw new BusinessRuleError("المراسلة غير موجودة");
    if (letter.direction !== "OUTGOING" || !canTransitionOutgoing(letter.status, "APPROVED")) {
      throw new BusinessRuleError("يمكن اعتماد المراسلات الصادرة في حالة «مسودة» فقط");
    }

    assertNotSelfApproval(session.user.id, letter.createdById);

    const updated = await tx
      .update(correspondences)
      .set({
        status: "APPROVED",
        annotation: input.comment || letter.annotation,
        annotatedById: session.user.id,
        annotatedAt: new Date(),
        version: sql`${correspondences.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(correspondences.id, letter.id), eq(correspondences.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await audit({
      action: "CORRESPONDENCE_OUTGOING_APPROVED",
      entityType: "Correspondence",
      entityId: letter.id,
      scope: "ARCHIVE",
      before: { status: letter.status },
      after: { status: "APPROVED", comment: input.comment || null },
    });

    revalidatePath(`/archive/${letter.id}`);
    revalidatePath("/archive");
  },
});

export const markOutgoingSentAction = createAuthorizedAction({
  permission: "archive.letter.follow",
  schema: markOutgoingSentSchema,
  handler: async ({ input, tx, audit }) => {
    const [letter] = await tx
      .select()
      .from(correspondences)
      .where(eq(correspondences.id, input.correspondenceId));
    if (!letter) throw new BusinessRuleError("المراسلة غير موجودة");
    if (letter.direction !== "OUTGOING" || !canTransitionOutgoing(letter.status, "SENT")) {
      throw new BusinessRuleError("يجب اعتماد الصادر أولاً قبل تسجيل إرساله");
    }

    const updated = await tx
      .update(correspondences)
      .set({
        status: "SENT",
        sentAt: new Date(),
        sentMethod: input.sentMethod,
        version: sql`${correspondences.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(correspondences.id, letter.id), eq(correspondences.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await audit({
      action: "CORRESPONDENCE_OUTGOING_SENT",
      entityType: "Correspondence",
      entityId: letter.id,
      scope: "ARCHIVE",
      before: { status: letter.status },
      after: { status: "SENT", sentMethod: input.sentMethod },
    });

    revalidatePath(`/archive/${letter.id}`);
    revalidatePath("/archive");
  },
});

export const cancelCorrespondenceAction = createAuthorizedAction({
  permission: "archive.letter.register",
  schema: cancelCorrespondenceSchema,
  handler: async ({ input, tx, audit }) => {
    const [letter] = await tx
      .select()
      .from(correspondences)
      .where(eq(correspondences.id, input.correspondenceId));
    if (!letter) throw new BusinessRuleError("المراسلة غير موجودة");

    const canCancel =
      letter.direction === "INCOMING"
        ? canTransitionIncoming(letter.status, "CANCELLED")
        : canTransitionOutgoing(letter.status, "CANCELLED");

    if (!canCancel) {
      throw new BusinessRuleError("لا يمكن إلغاء مراسلة مغلقة أو مرسلة بالفعل");
    }

    const updated = await tx
      .update(correspondences)
      .set({
        status: "CANCELLED",
        statusReason: input.reason,
        version: sql`${correspondences.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(correspondences.id, letter.id), eq(correspondences.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await audit({
      action: "CORRESPONDENCE_CANCELLED",
      entityType: "Correspondence",
      entityId: letter.id,
      scope: "ARCHIVE",
      before: { status: letter.status },
      after: { status: "CANCELLED", reason: input.reason },
    });

    revalidatePath(`/archive/${letter.id}`);
    revalidatePath("/archive");
  },
});
