"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  approvals,
  documentRequirements,
  familyMembers,
  files,
  guardians,
  members,
  membershipCategories,
  subscriptions,
} from "@/db/schema";
import { BusinessRuleError, createAuthorizedAction } from "@/lib/action-wrapper";
import { normalizeArabic } from "@/lib/arabic";
import { getFiscalYearEnd } from "@/lib/dates";
import { calculateAgeYears, parseEgyptianNationalId } from "@/lib/egyptian-id";
import { toMoneyString } from "@/lib/money";
import { nextDocumentNumber } from "@/lib/numbering";
import { assertNotSelfApproval } from "@/lib/permissions";
import {
  activateMemberSchema,
  createMemberSchema,
  memberWorkflowDecisionSchema,
  rejectMemberSchema,
  renewSubscriptionSchema,
  suspendMemberSchema,
  toggleDocumentRequirementSchema,
  updateCategorySchema,
} from "@/modules/members/schemas/member-schemas";

function addMonthsToDateStr(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + months, d));
  return dt.toISOString().slice(0, 10);
}

function todayCairoDateStr(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export const createMemberAction = createAuthorizedAction({
  permission: "members.member.create",
  schema: createMemberSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [category] = await tx
      .select()
      .from(membershipCategories)
      .where(eq(membershipCategories.id, input.categoryId));

    if (!category || !category.isActive) {
      throw new BusinessRuleError("فئة العضوية المختارة غير متاحة");
    }

    let birthDate = input.birthDate;
    let gender = input.gender;
    let nationalId: string | null = null;
    let passportNo: string | null = null;

    if (input.isEgyptian) {
      const parsed = parseEgyptianNationalId(input.nationalId ?? "");
      if (!parsed.ok) throw new BusinessRuleError(parsed.error);
      nationalId = parsed.data.nationalId;
      birthDate = parsed.data.birthDate;
      gender = parsed.data.gender;

      const [dup] = await tx
        .select({ id: members.id })
        .from(members)
        .where(eq(members.nationalId, nationalId));
      if (dup) throw new BusinessRuleError("الرقم القومي مسجّل بالفعل لعضو آخر");
    } else {
      passportNo = (input.passportNo ?? "").trim();
      const [dup] = await tx
        .select({ id: members.id })
        .from(members)
        .where(eq(members.passportNo, passportNo));
      if (dup) throw new BusinessRuleError("رقم جواز السفر مسجّل بالفعل لعضو آخر");
    }

    const age = calculateAgeYears(birthDate);
    if (age < category.minAge) {
      throw new BusinessRuleError(
        `عمر المتقدم (${age} سنة) أقل من الحد الأدنى المسموح لفئة «${category.nameAr}» (${category.minAge} سنة)`,
      );
    }
    if (category.maxAge !== null && age > category.maxAge) {
      throw new BusinessRuleError(
        `عمر المتقدم (${age} سنة) يتجاوز الحد الأقصى المسموح لفئة «${category.nameAr}» (${category.maxAge} سنة)`,
      );
    }

    if (age < 18 && !input.guardian) {
      throw new BusinessRuleError("بيانات ولي الأمر إلزامية لمن هم دون 18 عاماً");
    }

    const fyEnd = getFiscalYearEnd();
    const applicationNo = await nextDocumentNumber(tx, "MEMBER_APP", fyEnd, "APP");

    const [created] = await tx
      .insert(members)
      .values({
        applicationNo,
        nationalId,
        passportNo,
        fullName: input.fullName,
        fullNameNormalized: normalizeArabic(input.fullName),
        birthDate,
        gender,
        job: input.job || null,
        address: input.address,
        workplace: input.workplace || null,
        syndicateMembership: input.syndicateMembership || null,
        otherClubMembership: input.otherClubMembership || null,
        phone: input.phone,
        homePhone: input.homePhone || null,
        workPhone: input.workPhone || null,
        district: input.district || null,
        governorate: input.governorate || "أسيوط",
        supportedActivities: input.supportedActivities,
        favoriteHobby: input.favoriteHobby || null,
        favoriteGame: input.favoriteGame || null,
        formerWorkingMemberNo: input.formerWorkingMemberNo || null,
        declarationAccepted: true,
        applicationDate: input.applicationDate,
        categoryId: category.id,
        status: "PENDING",
        createdById: session.user.id,
      })
      .returning();

    if (input.guardian) {
      await tx.insert(guardians).values({
        memberId: created.id,
        name: input.guardian.name,
        nationalId: input.guardian.nationalId,
        phone: input.guardian.phone,
        consentAt: new Date(),
        createdById: session.user.id,
      });
    }

    if (input.familyMembers.length > 0) {
      await tx.insert(familyMembers).values(
        input.familyMembers.map((fm) => ({
          memberId: created.id,
          name: fm.name,
          birthDate: fm.birthDate,
          relation: fm.relation,
          createdById: session.user.id,
        })),
      );
    }

    await audit({
      action: "MEMBER_APPLICATION_CREATED",
      entityType: "Member",
      entityId: created.id,
      scope: "MEMBERS",
      after: {
        applicationNo: created.applicationNo,
        fullName: created.fullName,
        categoryKey: category.key,
        status: created.status,
      },
    });

    revalidatePath("/members");
    return { id: created.id, applicationNo: created.applicationNo };
  },
});

export const reviewMemberAction = createAuthorizedAction({
  permission: "members.member.review",
  schema: memberWorkflowDecisionSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [member] = await tx.select().from(members).where(eq(members.id, input.memberId));
    if (!member) throw new BusinessRuleError("طلب العضوية غير موجود");
    if (member.status !== "PENDING") {
      throw new BusinessRuleError("يمكن مراجعة الطلبات في حالة «قيد التسجيل» فقط");
    }

    assertNotSelfApproval(session.user.id, member.createdById);

    const updated = await tx
      .update(members)
      .set({
        status: "REVIEWED",
        version: sql`${members.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(members.id, member.id), eq(members.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await tx.insert(approvals).values({
      entityType: "MEMBER",
      entityId: member.id,
      step: "DIRECTOR_REVIEW",
      userId: session.user.id,
      decision: "APPROVED",
      comment: input.comment || null,
      createdById: session.user.id,
    });

    await audit({
      action: "MEMBER_REVIEWED",
      entityType: "Member",
      entityId: member.id,
      scope: "MEMBERS",
      before: { status: member.status },
      after: { status: "REVIEWED", comment: input.comment || null },
    });

    revalidatePath(`/members/${member.id}`);
    revalidatePath("/members");
  },
});

export const approveMemberAction = createAuthorizedAction({
  permission: "members.member.approve",
  schema: memberWorkflowDecisionSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [member] = await tx.select().from(members).where(eq(members.id, input.memberId));
    if (!member) throw new BusinessRuleError("طلب العضوية غير موجود");
    if (member.status !== "REVIEWED") {
      throw new BusinessRuleError("يجب أن يمر الطلب بمراجعة المدير التنفيذي قبل الاعتماد النهائي");
    }

    assertNotSelfApproval(session.user.id, member.createdById);

    const [category] = await tx
      .select()
      .from(membershipCategories)
      .where(eq(membershipCategories.id, member.categoryId));

    const reqDocs = await tx
      .select()
      .from(documentRequirements)
      .where(
        and(
          eq(documentRequirements.categoryKey, category.key),
          eq(documentRequirements.required, true),
        ),
      );

    const uploadedFiles = await tx
      .select({ documentKind: files.documentKind })
      .from(files)
      .where(and(eq(files.entityType, "MEMBER"), eq(files.entityId, member.id)));

    const uploadedKinds = new Set(uploadedFiles.map((f) => f.documentKind));
    const missing = reqDocs.filter((r) => !uploadedKinds.has(r.documentKind));
    if (missing.length > 0) {
      throw new BusinessRuleError(
        `لا يمكن الاعتماد قبل استيفاء المرفقات الإلزامية: ${missing.map((m) => m.nameAr).join("، ")}`,
      );
    }

    const updated = await tx
      .update(members)
      .set({
        status: "APPROVED_AWAITING_PAYMENT",
        version: sql`${members.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(members.id, member.id), eq(members.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await tx.insert(approvals).values({
      entityType: "MEMBER",
      entityId: member.id,
      step: "CHAIRMAN_APPROVAL",
      userId: session.user.id,
      decision: "APPROVED",
      comment: input.comment || null,
      createdById: session.user.id,
    });

    await audit({
      action: "MEMBER_APPROVED",
      entityType: "Member",
      entityId: member.id,
      scope: "MEMBERS",
      before: { status: member.status },
      after: { status: "APPROVED_AWAITING_PAYMENT", comment: input.comment || null },
    });

    revalidatePath(`/members/${member.id}`);
    revalidatePath("/members");
  },
});

export const rejectMemberAction = createAuthorizedAction({
  permission: "members.member.approve",
  schema: rejectMemberSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [member] = await tx.select().from(members).where(eq(members.id, input.memberId));
    if (!member) throw new BusinessRuleError("طلب العضوية غير موجود");
    if (member.status !== "PENDING" && member.status !== "REVIEWED") {
      throw new BusinessRuleError("لا يمكن رفض هذا الطلب في حالته الحالية");
    }

    assertNotSelfApproval(session.user.id, member.createdById);

    const updated = await tx
      .update(members)
      .set({
        status: "REJECTED",
        statusReason: input.reason,
        version: sql`${members.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(members.id, member.id), eq(members.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await tx.insert(approvals).values({
      entityType: "MEMBER",
      entityId: member.id,
      step: "CHAIRMAN_APPROVAL",
      userId: session.user.id,
      decision: "REJECTED",
      comment: input.reason,
      createdById: session.user.id,
    });

    await audit({
      action: "MEMBER_REJECTED",
      entityType: "Member",
      entityId: member.id,
      scope: "MEMBERS",
      before: { status: member.status },
      after: { status: "REJECTED", reason: input.reason },
    });

    revalidatePath(`/members/${member.id}`);
    revalidatePath("/members");
  },
});

export const activateMemberWithReceiptAction = createAuthorizedAction({
  permission: "members.member.create",
  schema: activateMemberSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [member] = await tx.select().from(members).where(eq(members.id, input.memberId));
    if (!member) throw new BusinessRuleError("طلب العضوية غير موجود");
    if (member.status !== "APPROVED_AWAITING_PAYMENT") {
      throw new BusinessRuleError("يجب اعتماد الطلب أولاً قبل تفعيل العضوية بإيصال السداد");
    }

    const [category] = await tx
      .select()
      .from(membershipCategories)
      .where(eq(membershipCategories.id, member.categoryId));

    const fyEnd = getFiscalYearEnd();
    const memberNo =
      member.memberNo ?? (await nextDocumentNumber(tx, "MEMBER_NO", fyEnd, "MEM"));
    const startsAt = todayCairoDateStr();
    const endsAt = addMonthsToDateStr(startsAt, category.durationMonths);
    const amount = toMoneyString(category.fee);

    const updated = await tx
      .update(members)
      .set({
        memberNo,
        status: "ACTIVE",
        statusReason: null,
        version: sql`${members.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(members.id, member.id), eq(members.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    const [sub] = await tx
      .insert(subscriptions)
      .values({
        memberId: member.id,
        categoryId: category.id,
        startsAt,
        endsAt,
        amount,
        paperReceiptNo: input.paperReceiptNo,
        status: "ACTIVE",
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "MEMBER_ACTIVATED",
      entityType: "Member",
      entityId: member.id,
      scope: "MEMBERS",
      before: { status: member.status },
      after: {
        status: "ACTIVE",
        memberNo,
        subscriptionId: sub.id,
        paperReceiptNo: input.paperReceiptNo,
        amount,
        startsAt,
        endsAt,
      },
    });

    revalidatePath(`/members/${member.id}`);
    revalidatePath("/members");
    return { memberNo, subscriptionId: sub.id };
  },
});

export const renewSubscriptionAction = createAuthorizedAction({
  permission: "members.member.edit",
  schema: renewSubscriptionSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [member] = await tx.select().from(members).where(eq(members.id, input.memberId));
    if (!member) throw new BusinessRuleError("العضو غير موجود");
    if (member.status !== "ACTIVE" && member.status !== "EXPIRED") {
      throw new BusinessRuleError("يمكن تجديد الاشتراك للعضويات النشطة أو المنتهية فقط");
    }

    const [category] = await tx
      .select()
      .from(membershipCategories)
      .where(eq(membershipCategories.id, member.categoryId));

    const [lastSub] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.memberId, member.id))
      .orderBy(desc(subscriptions.endsAt))
      .limit(1);

    const today = todayCairoDateStr();
    const startsAt = lastSub && lastSub.endsAt > today ? lastSub.endsAt : today;
    const endsAt = addMonthsToDateStr(startsAt, category.durationMonths);
    const amount = toMoneyString(category.fee);

    const [sub] = await tx
      .insert(subscriptions)
      .values({
        memberId: member.id,
        categoryId: category.id,
        startsAt,
        endsAt,
        amount,
        paperReceiptNo: input.paperReceiptNo,
        status: "ACTIVE",
        createdById: session.user.id,
      })
      .returning();

    await tx
      .update(members)
      .set({
        status: "ACTIVE",
        version: sql`${members.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(members.id, member.id));

    await audit({
      action: "SUBSCRIPTION_RENEWED",
      entityType: "Member",
      entityId: member.id,
      scope: "MEMBERS",
      after: {
        subscriptionId: sub.id,
        paperReceiptNo: input.paperReceiptNo,
        amount,
        startsAt,
        endsAt,
      },
    });

    revalidatePath(`/members/${member.id}`);
    revalidatePath("/members");
    return sub;
  },
});

export const suspendMemberAction = createAuthorizedAction({
  permission: "members.member.approve",
  schema: suspendMemberSchema,
  handler: async ({ input, tx, audit }) => {
    const [member] = await tx.select().from(members).where(eq(members.id, input.memberId));
    if (!member) throw new BusinessRuleError("العضو غير موجود");

    const nextStatus = input.suspend ? "SUSPENDED" : "ACTIVE";
    const updated = await tx
      .update(members)
      .set({
        status: nextStatus,
        statusReason: input.suspend ? input.reason : null,
        version: sql`${members.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(members.id, member.id), eq(members.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await audit({
      action: input.suspend ? "MEMBER_SUSPENDED" : "MEMBER_REACTIVATED",
      entityType: "Member",
      entityId: member.id,
      scope: "MEMBERS",
      before: { status: member.status },
      after: { status: nextStatus, reason: input.reason },
    });

    revalidatePath(`/members/${member.id}`);
    revalidatePath("/members");
  },
});

export const updateMembershipCategoryAction = createAuthorizedAction({
  permission: "members.settings.manage",
  schema: updateCategorySchema,
  handler: async ({ input, tx, audit }) => {
    const [before] = await tx
      .select()
      .from(membershipCategories)
      .where(eq(membershipCategories.id, input.id));
    if (!before) throw new BusinessRuleError("فئة العضوية غير موجودة");

    const fee = toMoneyString(input.fee);
    await tx
      .update(membershipCategories)
      .set({
        nameAr: input.nameAr,
        fee,
        durationMonths: input.durationMonths,
        minAge: input.minAge,
        maxAge: input.maxAge,
        updatedAt: new Date(),
      })
      .where(eq(membershipCategories.id, input.id));

    await audit({
      action: "MEMBERSHIP_CATEGORY_UPDATED",
      entityType: "MembershipCategory",
      entityId: input.id,
      scope: "MEMBERS",
      before: { fee: before.fee, durationMonths: before.durationMonths, minAge: before.minAge, maxAge: before.maxAge },
      after: { fee, durationMonths: input.durationMonths, minAge: input.minAge, maxAge: input.maxAge },
    });

    revalidatePath("/members/settings");
    revalidatePath("/members/new");
  },
});

export const toggleDocumentRequirementAction = createAuthorizedAction({
  permission: "members.settings.manage",
  schema: toggleDocumentRequirementSchema,
  handler: async ({ input, tx, audit }) => {
    const [before] = await tx
      .select()
      .from(documentRequirements)
      .where(eq(documentRequirements.id, input.id));
    if (!before) throw new BusinessRuleError("متطلب المرفق غير موجود");

    await tx
      .update(documentRequirements)
      .set({ required: input.required, updatedAt: new Date() })
      .where(eq(documentRequirements.id, input.id));

    await audit({
      action: "DOCUMENT_REQUIREMENT_UPDATED",
      entityType: "DocumentRequirement",
      entityId: input.id,
      scope: "MEMBERS",
      before: { required: before.required },
      after: { required: input.required },
    });

    revalidatePath("/members/settings");
  },
});
