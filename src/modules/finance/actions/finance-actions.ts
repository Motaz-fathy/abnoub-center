"use server";

import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  accounts,
  activities,
  approvals,
  budgetLines,
  fiscalYears,
  members,
  membershipCategories,
  paymentVouchers,
  receipts,
  subscriptions,
  workbookCategoryMappings,
} from "@/db/schema";
import type { DbTransaction } from "@/db";
import { BusinessRuleError, createAuthorizedAction } from "@/lib/action-wrapper";
import { getFiscalYearEnd } from "@/lib/dates";
import { parseEgyptianNationalId } from "@/lib/egyptian-id";
import { normalizeArabic } from "@/lib/arabic";
import { toMoneyString } from "@/lib/money";
import { nextDocumentNumber } from "@/lib/numbering";
import { assertNotSelfApproval } from "@/lib/permissions";
import { tafqeetEgp } from "@/lib/tafqeet";
import {
  canTransitionReceipt,
  canTransitionVoucher,
  isBudgetOverrun,
} from "@/modules/finance/policies/finance-policy";
import {
  cancelReceiptSchema,
  closeFiscalYearSchema,
  confirmExcelImportSchema,
  createAccountSchema,
  createActivitySchema,
  createReceiptSchema,
  createVoucherSchema,
  postReceiptSchema,
  returnOrCancelVoucherSchema,
  reverseReceiptSchema,
  reverseVoucherSchema,
  updateAccountSchema,
  updateActivityStatusSchema,
  updateWorkbookMappingSchema,
  voucherStepSchema,
} from "@/modules/finance/schemas/finance-schemas";

async function requireOpenFiscalYear(tx: DbTransaction) {
  const [fy] = await tx
    .select()
    .from(fiscalYears)
    .where(eq(fiscalYears.status, "OPEN"))
    .limit(1);
  if (!fy) {
    throw new BusinessRuleError("لا توجد سنة مالية مفتوحة — لا يمكن تسجيل أي قيود مالية");
  }
  return fy;
}

async function assertFiscalYearOpenById(tx: DbTransaction, fiscalYearId: string) {
  const [fy] = await tx.select().from(fiscalYears).where(eq(fiscalYears.id, fiscalYearId));
  if (!fy || fy.status !== "OPEN") {
    throw new BusinessRuleError("السنة المالية مغلقة ولا تقبل أي تعديلات أو قيود جديدة");
  }
  return fy;
}

async function getBudgetLineSpentAndCommitted(
  tx: DbTransaction,
  fiscalYearId: string,
  budgetLineId: string,
  excludeVoucherId?: string,
): Promise<string> {
  const rows = await tx
    .select({ id: paymentVouchers.id, amount: paymentVouchers.amount })
    .from(paymentVouchers)
    .where(
      and(
        eq(paymentVouchers.fiscalYearId, fiscalYearId),
        eq(paymentVouchers.budgetLineId, budgetLineId),
        inArray(paymentVouchers.status, [
          "SUBMITTED",
          "TREASURER_REVIEWED",
          "DIRECTOR_REVIEWED",
          "APPROVED",
          "PAID",
          "REVERSED",
        ]),
      ),
    );

  let total = new Decimal(0);
  for (const r of rows) {
    if (excludeVoucherId && r.id === excludeVoucherId) continue;
    total = total.plus(new Decimal(r.amount));
  }
  return total.toFixed(2);
}

// ============================================================================
// Accounts
// ============================================================================

export const createAccountAction = createAuthorizedAction({
  permission: "finance.receipt.post",
  schema: createAccountSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [dup] = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.name, input.name));
    if (dup) throw new BusinessRuleError("اسم الحساب مسجّل بالفعل");

    const openingBalance = toMoneyString(input.openingBalance);
    const [created] = await tx
      .insert(accounts)
      .values({
        name: input.name,
        type: input.type,
        purpose: input.purpose || null,
        openingBalance,
        isActive: true,
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "FINANCE_ACCOUNT_CREATED",
      entityType: "Account",
      entityId: created.id,
      scope: "FINANCE",
      after: { name: created.name, type: created.type, openingBalance },
    });

    revalidatePath("/finance/accounts");
    revalidatePath("/finance");
    return created;
  },
});

export const updateAccountAction = createAuthorizedAction({
  permission: "finance.receipt.post",
  schema: updateAccountSchema,
  handler: async ({ input, tx, audit }) => {
    const [before] = await tx.select().from(accounts).where(eq(accounts.id, input.accountId));
    if (!before) throw new BusinessRuleError("الحساب غير موجود");

    const openingBalance = toMoneyString(input.openingBalance);
    await tx
      .update(accounts)
      .set({
        name: input.name,
        purpose: input.purpose || null,
        openingBalance,
        isActive: input.isActive,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, before.id));

    await audit({
      action: "FINANCE_ACCOUNT_UPDATED",
      entityType: "Account",
      entityId: before.id,
      scope: "FINANCE",
      before: { name: before.name, openingBalance: before.openingBalance, isActive: before.isActive },
      after: { name: input.name, openingBalance, isActive: input.isActive },
    });

    revalidatePath("/finance/accounts");
    revalidatePath("/finance");
  },
});

// ============================================================================
// Receipts (DRAFT -> POSTED -> REVERSED)
// ============================================================================

export const createReceiptAction = createAuthorizedAction({
  permission: "finance.receipt.create",
  schema: createReceiptSchema,
  handler: async ({ input, session, tx, audit }) => {
    const fy = await requireOpenFiscalYear(tx);

    const [dupSerial] = await tx
      .select({ id: receipts.id })
      .from(receipts)
      .where(eq(receipts.paperSerialNo, input.paperSerialNo));
    if (dupSerial) {
      throw new BusinessRuleError("رقم الإيصال الورقي المسلسل مسجّل بالفعل");
    }

    const fyYear = getFiscalYearEnd(new Date(`${input.date}T12:00:00Z`));
    const number = await nextDocumentNumber(tx, "FINANCE_RECEIPT", fyYear, "REC");
    const amount = toMoneyString(input.amount);
    const amountInWords = tafqeetEgp(amount);

    const [created] = await tx
      .insert(receipts)
      .values({
        fiscalYearId: fy.id,
        number,
        date: input.date,
        payerName: input.payerName,
        memberId: input.memberId ? input.memberId : null,
        amount,
        amountInWords,
        purpose: input.purpose,
        budgetLineId: input.budgetLineId,
        accountId: input.accountId,
        workbookCategory: input.workbookCategory || null,
        method: input.method,
        paperSerialNo: input.paperSerialNo,
        receiverName: input.receiverName,
        status: "DRAFT",
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "RECEIPT_DRAFT_CREATED",
      entityType: "Receipt",
      entityId: created.id,
      scope: "FINANCE",
      after: { number, paperSerialNo: created.paperSerialNo, amount, payerName: created.payerName },
    });

    revalidatePath("/finance/receipts");
    revalidatePath("/finance");
    return created;
  },
});

export const postReceiptAction = createAuthorizedAction({
  permission: "finance.receipt.post",
  schema: postReceiptSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [rec] = await tx.select().from(receipts).where(eq(receipts.id, input.receiptId));
    if (!rec) throw new BusinessRuleError("الإيصال غير موجود");
    await assertFiscalYearOpenById(tx, rec.fiscalYearId);

    if (!canTransitionReceipt(rec.status, "POSTED")) {
      throw new BusinessRuleError("يمكن ترحيل الإيصالات في حالة «مسودة» فقط");
    }
    assertNotSelfApproval(session.user.id, rec.createdById);

    const updated = await tx
      .update(receipts)
      .set({
        status: "POSTED",
        postedById: session.user.id,
        postedAt: new Date(),
        version: sql`${receipts.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(receipts.id, rec.id), eq(receipts.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    // Optional automatic Phase 2 member activation when receipt is linked to an approved member
    if (input.activateLinkedMember && rec.memberId) {
      const [member] = await tx.select().from(members).where(eq(members.id, rec.memberId));
      if (member && member.status === "APPROVED_AWAITING_PAYMENT") {
        const [cat] = await tx
          .select()
          .from(membershipCategories)
          .where(eq(membershipCategories.id, member.categoryId));
        const fyEnd = getFiscalYearEnd();
        const memberNo =
          member.memberNo ?? (await nextDocumentNumber(tx, "MEMBER_NO", fyEnd, "MEM"));
        const startsAt = rec.date;
        const [y, m, d] = startsAt.split("-").map(Number);
        const endsAt = new Date(Date.UTC(y, m - 1 + cat.durationMonths, d))
          .toISOString()
          .slice(0, 10);

        await tx
          .update(members)
          .set({ memberNo, status: "ACTIVE", updatedAt: new Date() })
          .where(eq(members.id, member.id));

        await tx.insert(subscriptions).values({
          memberId: member.id,
          categoryId: cat.id,
          startsAt,
          endsAt,
          amount: rec.amount,
          paperReceiptNo: rec.paperSerialNo,
          receiptId: rec.id,
          status: "ACTIVE",
          createdById: session.user.id,
        });
      }
    }

    await audit({
      action: "RECEIPT_POSTED",
      entityType: "Receipt",
      entityId: rec.id,
      scope: "FINANCE",
      before: { status: rec.status },
      after: { status: "POSTED", amount: rec.amount, number: rec.number },
    });

    revalidatePath("/finance/receipts");
    revalidatePath("/finance");
    revalidatePath("/finance/budget");
    revalidatePath("/finance/accounts");
  },
});

export const reverseReceiptAction = createAuthorizedAction({
  permission: "finance.receipt.reverse",
  schema: reverseReceiptSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [orig] = await tx.select().from(receipts).where(eq(receipts.id, input.receiptId));
    if (!orig) throw new BusinessRuleError("الإيصال غير موجود");
    await assertFiscalYearOpenById(tx, orig.fiscalYearId);

    if (!canTransitionReceipt(orig.status, "REVERSED")) {
      throw new BusinessRuleError("يمكن عمل قيد عكسي للإيصالات المرحّلة فقط");
    }

    const fyYear = getFiscalYearEnd();
    const revNumber = await nextDocumentNumber(tx, "FINANCE_REVERSAL", fyYear, "REV");
    const negAmount = new Decimal(orig.amount).negated().toFixed(2);

    const updatedOrig = await tx
      .update(receipts)
      .set({
        status: "REVERSED",
        statusReason: input.reason,
        version: sql`${receipts.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(receipts.id, orig.id), eq(receipts.version, input.version)))
      .returning({ id: receipts.id });

    if (updatedOrig.length === 0) {
      throw new BusinessRuleError("تم تعديل أو عكس الإيصال من جلسة أخرى — حدّث الصفحة");
    }

    const [reversal] = await tx
      .insert(receipts)
      .values({
        fiscalYearId: orig.fiscalYearId,
        number: revNumber,
        date: orig.date,
        payerName: orig.payerName,
        memberId: orig.memberId,
        amount: negAmount,
        amountInWords: `قيد عكسي: ${orig.amountInWords}`,
        purpose: `قيد عكسي للإيصال ${orig.number} — ${input.reason}`,
        budgetLineId: orig.budgetLineId,
        accountId: orig.accountId,
        workbookCategory: orig.workbookCategory,
        method: orig.method,
        paperSerialNo: null,
        receiverName: session.user.fullName,
        status: "POSTED",
        statusReason: input.reason,
        reversedFromId: orig.id,
        postedById: session.user.id,
        postedAt: new Date(),
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "RECEIPT_REVERSED",
      entityType: "Receipt",
      entityId: orig.id,
      scope: "FINANCE",
      before: { status: orig.status },
      after: { status: "REVERSED", reversalId: reversal.id, reversalNumber: revNumber, reason: input.reason },
    });

    revalidatePath("/finance/receipts");
    revalidatePath("/finance");
    revalidatePath("/finance/accounts");
    return reversal;
  },
});

export const cancelReceiptAction = createAuthorizedAction({
  permission: "finance.receipt.create",
  schema: cancelReceiptSchema,
  handler: async ({ input, tx, audit }) => {
    const [rec] = await tx.select().from(receipts).where(eq(receipts.id, input.receiptId));
    if (!rec) throw new BusinessRuleError("الإيصال غير موجود");
    await assertFiscalYearOpenById(tx, rec.fiscalYearId);
    if (!canTransitionReceipt(rec.status, "CANCELLED")) {
      throw new BusinessRuleError("لا يمكن إلغاء إيصال مرحّل — استخدم القيد العكسي");
    }

    const updated = await tx
      .update(receipts)
      .set({
        status: "CANCELLED",
        statusReason: input.reason,
        version: sql`${receipts.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(receipts.id, rec.id), eq(receipts.version, input.version)))
      .returning();

    if (updated.length === 0) {
      throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى — حدّث الصفحة وحاول مجدداً");
    }

    await audit({
      action: "RECEIPT_CANCELLED",
      entityType: "Receipt",
      entityId: rec.id,
      scope: "FINANCE",
      before: { status: rec.status },
      after: { status: "CANCELLED", reason: input.reason },
    });

    revalidatePath("/finance/receipts");
  },
});

// ============================================================================
// Payment Vouchers (DRAFT -> SUBMITTED -> TREASURER -> DIRECTOR -> APPROVED -> PAID)
// ============================================================================

export const createVoucherAction = createAuthorizedAction({
  permission: "finance.voucher.create",
  schema: createVoucherSchema,
  handler: async ({ input, session, tx, audit }) => {
    const fy = await requireOpenFiscalYear(tx);
    const fyYear = getFiscalYearEnd(new Date(`${input.date}T12:00:00Z`));
    const number = await nextDocumentNumber(tx, "FINANCE_VOUCHER", fyYear, "VCH");
    const amount = toMoneyString(input.amount);
    const amountInWords = tafqeetEgp(amount);

    const [created] = await tx
      .insert(paymentVouchers)
      .values({
        fiscalYearId: fy.id,
        number,
        date: input.date,
        payee: input.payee,
        amount,
        amountInWords,
        budgetLineId: input.budgetLineId,
        activityId: input.activityId ? input.activityId : null,
        accountId: input.accountId,
        workbookCategory: input.workbookCategory || null,
        description: input.description,
        method: input.method,
        status: "DRAFT",
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "VOUCHER_DRAFT_CREATED",
      entityType: "PaymentVoucher",
      entityId: created.id,
      scope: "FINANCE",
      after: { number, payee: created.payee, amount, budgetLineId: created.budgetLineId },
    });

    revalidatePath("/finance/vouchers");
    revalidatePath("/finance");
    return created;
  },
});

export const submitVoucherAction = createAuthorizedAction({
  permission: "finance.voucher.create",
  schema: voucherStepSchema,
  handler: async ({ input, tx, audit }) => {
    const [v] = await tx
      .select()
      .from(paymentVouchers)
      .where(eq(paymentVouchers.id, input.voucherId));
    if (!v) throw new BusinessRuleError("إذن الصرف غير موجود");
    await assertFiscalYearOpenById(tx, v.fiscalYearId);
    if (!canTransitionVoucher(v.status, "SUBMITTED")) {
      throw new BusinessRuleError("يمكن إرسال أذون الصرف في حالة «مسودة» فقط");
    }

    const updated = await tx
      .update(paymentVouchers)
      .set({
        status: "SUBMITTED",
        version: sql`${paymentVouchers.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(paymentVouchers.id, v.id), eq(paymentVouchers.version, input.version)))
      .returning();
    if (updated.length === 0) throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى");

    await audit({
      action: "VOUCHER_SUBMITTED",
      entityType: "PaymentVoucher",
      entityId: v.id,
      scope: "FINANCE",
      before: { status: v.status },
      after: { status: "SUBMITTED" },
    });

    revalidatePath("/finance/vouchers");
    revalidatePath("/finance/approvals");
  },
});

export const reviewVoucherTreasurerAction = createAuthorizedAction({
  permission: "finance.voucher.review_treasurer",
  schema: voucherStepSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [v] = await tx
      .select()
      .from(paymentVouchers)
      .where(eq(paymentVouchers.id, input.voucherId));
    if (!v) throw new BusinessRuleError("إذن الصرف غير موجود");
    await assertFiscalYearOpenById(tx, v.fiscalYearId);
    if (!canTransitionVoucher(v.status, "TREASURER_REVIEWED")) {
      throw new BusinessRuleError("إذن الصرف ليس في مرحلة مراجعة أمين الصندوق");
    }
    assertNotSelfApproval(session.user.id, v.createdById);

    const updated = await tx
      .update(paymentVouchers)
      .set({
        status: "TREASURER_REVIEWED",
        version: sql`${paymentVouchers.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(paymentVouchers.id, v.id), eq(paymentVouchers.version, input.version)))
      .returning();
    if (updated.length === 0) throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى");

    await tx.insert(approvals).values({
      entityType: "VOUCHER",
      entityId: v.id,
      step: "TREASURER_REVIEW",
      userId: session.user.id,
      decision: "APPROVED",
      comment: input.comment || null,
      createdById: session.user.id,
    });

    await audit({
      action: "VOUCHER_TREASURER_REVIEWED",
      entityType: "PaymentVoucher",
      entityId: v.id,
      scope: "FINANCE",
      before: { status: v.status },
      after: { status: "TREASURER_REVIEWED", comment: input.comment || null },
    });

    revalidatePath("/finance/vouchers");
    revalidatePath("/finance/approvals");
  },
});

export const reviewVoucherDirectorAction = createAuthorizedAction({
  permission: "finance.voucher.review_director",
  schema: voucherStepSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [v] = await tx
      .select()
      .from(paymentVouchers)
      .where(eq(paymentVouchers.id, input.voucherId));
    if (!v) throw new BusinessRuleError("إذن الصرف غير موجود");
    await assertFiscalYearOpenById(tx, v.fiscalYearId);
    if (!canTransitionVoucher(v.status, "DIRECTOR_REVIEWED")) {
      throw new BusinessRuleError("إذن الصرف ليس في مرحلة مراجعة المدير التنفيذي");
    }
    assertNotSelfApproval(session.user.id, v.createdById);

    const updated = await tx
      .update(paymentVouchers)
      .set({
        status: "DIRECTOR_REVIEWED",
        version: sql`${paymentVouchers.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(paymentVouchers.id, v.id), eq(paymentVouchers.version, input.version)))
      .returning();
    if (updated.length === 0) throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى");

    await tx.insert(approvals).values({
      entityType: "VOUCHER",
      entityId: v.id,
      step: "DIRECTOR_REVIEW",
      userId: session.user.id,
      decision: "APPROVED",
      comment: input.comment || null,
      createdById: session.user.id,
    });

    await audit({
      action: "VOUCHER_DIRECTOR_REVIEWED",
      entityType: "PaymentVoucher",
      entityId: v.id,
      scope: "FINANCE",
      before: { status: v.status },
      after: { status: "DIRECTOR_REVIEWED", comment: input.comment || null },
    });

    revalidatePath("/finance/vouchers");
    revalidatePath("/finance/approvals");
  },
});

export const approveVoucherChairmanAction = createAuthorizedAction({
  permission: "finance.voucher.approve_final",
  schema: voucherStepSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [v] = await tx
      .select()
      .from(paymentVouchers)
      .where(eq(paymentVouchers.id, input.voucherId));
    if (!v) throw new BusinessRuleError("إذن الصرف غير موجود");
    await assertFiscalYearOpenById(tx, v.fiscalYearId);
    if (!canTransitionVoucher(v.status, "APPROVED")) {
      throw new BusinessRuleError("إذن الصرف ليس في مرحلة الاعتماد النهائي");
    }
    assertNotSelfApproval(session.user.id, v.createdById);

    // Budget overrun check (§14.4)
    const [line] = await tx
      .select()
      .from(budgetLines)
      .where(eq(budgetLines.id, v.budgetLineId));
    const spent = await getBudgetLineSpentAndCommitted(tx, v.fiscalYearId, v.budgetLineId, v.id);
    const check = isBudgetOverrun({
      plannedAmount: line.plannedAmount,
      spentAndCommitted: spent,
      newAmount: v.amount,
    });

    if (check.overrun && !input.overrunApproved) {
      throw new BusinessRuleError(
        `تنبيه تجاوز الميزانية: سيتجاوز الصرف على بند «${line.name}» المعتمد بمقدار ${check.excessAmount} ج.م — يرجى تفعيل موافقة تجاوز البند صراحةً`,
      );
    }

    const updated = await tx
      .update(paymentVouchers)
      .set({
        status: "APPROVED",
        overrunApproved: check.overrun ? true : false,
        version: sql`${paymentVouchers.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(paymentVouchers.id, v.id), eq(paymentVouchers.version, input.version)))
      .returning();
    if (updated.length === 0) throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى");

    await tx.insert(approvals).values({
      entityType: "VOUCHER",
      entityId: v.id,
      step: "CHAIRMAN_APPROVAL",
      userId: session.user.id,
      decision: "APPROVED",
      comment: input.comment || (check.overrun ? "موافقة صريحة على تجاوز بند الميزانية" : null),
      createdById: session.user.id,
    });

    await audit({
      action: "VOUCHER_APPROVED",
      entityType: "PaymentVoucher",
      entityId: v.id,
      scope: "FINANCE",
      before: { status: v.status },
      after: { status: "APPROVED", overrunApproved: check.overrun, comment: input.comment || null },
    });

    revalidatePath("/finance/vouchers");
    revalidatePath("/finance/approvals");
  },
});

export const returnVoucherAction = createAuthorizedAction({
  permission: "finance.voucher.view",
  schema: returnOrCancelVoucherSchema,
  handler: async ({ input, session, tx, audit }) => {
    const canReturn =
      session.permissions.has("finance.voucher.review_treasurer") ||
      session.permissions.has("finance.voucher.review_director") ||
      session.permissions.has("finance.voucher.approve_final");
    if (!canReturn) throw new BusinessRuleError("ليس لديك صلاحية إرجاع إذن الصرف");

    const [v] = await tx
      .select()
      .from(paymentVouchers)
      .where(eq(paymentVouchers.id, input.voucherId));
    if (!v) throw new BusinessRuleError("إذن الصرف غير موجود");
    await assertFiscalYearOpenById(tx, v.fiscalYearId);
    if (!canTransitionVoucher(v.status, "DRAFT")) {
      throw new BusinessRuleError("لا يمكن إرجاع إذن الصرف في حالته الحالية");
    }

    const updated = await tx
      .update(paymentVouchers)
      .set({
        status: "DRAFT",
        statusReason: input.reason,
        version: sql`${paymentVouchers.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(paymentVouchers.id, v.id), eq(paymentVouchers.version, input.version)))
      .returning();
    if (updated.length === 0) throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى");

    await tx.insert(approvals).values({
      entityType: "VOUCHER",
      entityId: v.id,
      step: v.status,
      userId: session.user.id,
      decision: "RETURNED",
      comment: input.reason,
      createdById: session.user.id,
    });

    await audit({
      action: "VOUCHER_RETURNED",
      entityType: "PaymentVoucher",
      entityId: v.id,
      scope: "FINANCE",
      before: { status: v.status },
      after: { status: "DRAFT", reason: input.reason },
    });

    revalidatePath("/finance/vouchers");
    revalidatePath("/finance/approvals");
  },
});

export const payVoucherAction = createAuthorizedAction({
  permission: "finance.voucher.pay",
  schema: voucherStepSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [v] = await tx
      .select()
      .from(paymentVouchers)
      .where(eq(paymentVouchers.id, input.voucherId));
    if (!v) throw new BusinessRuleError("إذن الصرف غير موجود");
    await assertFiscalYearOpenById(tx, v.fiscalYearId);
    if (!canTransitionVoucher(v.status, "PAID")) {
      throw new BusinessRuleError("يجب اعتماد إذن الصرف نهائياً قبل الصرف الفعلي");
    }
    assertNotSelfApproval(session.user.id, v.createdById);

    const updated = await tx
      .update(paymentVouchers)
      .set({
        status: "PAID",
        paidById: session.user.id,
        paidAt: new Date(),
        version: sql`${paymentVouchers.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(paymentVouchers.id, v.id), eq(paymentVouchers.version, input.version)))
      .returning();
    if (updated.length === 0) throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى");

    await audit({
      action: "VOUCHER_PAID",
      entityType: "PaymentVoucher",
      entityId: v.id,
      scope: "FINANCE",
      before: { status: v.status },
      after: { status: "PAID", amount: v.amount, number: v.number },
    });

    revalidatePath("/finance/vouchers");
    revalidatePath("/finance/approvals");
    revalidatePath("/finance/budget");
    revalidatePath("/finance/accounts");
    revalidatePath("/finance/activities");
    revalidatePath("/finance");
  },
});

export const cancelVoucherAction = createAuthorizedAction({
  permission: "finance.voucher.create",
  schema: returnOrCancelVoucherSchema,
  handler: async ({ input, tx, audit }) => {
    const [v] = await tx
      .select()
      .from(paymentVouchers)
      .where(eq(paymentVouchers.id, input.voucherId));
    if (!v) throw new BusinessRuleError("إذن الصرف غير موجود");
    await assertFiscalYearOpenById(tx, v.fiscalYearId);
    if (!canTransitionVoucher(v.status, "CANCELLED")) {
      throw new BusinessRuleError("لا يمكن إلغاء إذن صرف بعد الصرف الفعلي — استخدم القيد العكسي");
    }

    const updated = await tx
      .update(paymentVouchers)
      .set({
        status: "CANCELLED",
        statusReason: input.reason,
        version: sql`${paymentVouchers.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(paymentVouchers.id, v.id), eq(paymentVouchers.version, input.version)))
      .returning();
    if (updated.length === 0) throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى");

    await audit({
      action: "VOUCHER_CANCELLED",
      entityType: "PaymentVoucher",
      entityId: v.id,
      scope: "FINANCE",
      before: { status: v.status },
      after: { status: "CANCELLED", reason: input.reason },
    });

    revalidatePath("/finance/vouchers");
    revalidatePath("/finance/approvals");
  },
});

export const reverseVoucherAction = createAuthorizedAction({
  permission: "finance.receipt.reverse",
  schema: reverseVoucherSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [orig] = await tx
      .select()
      .from(paymentVouchers)
      .where(eq(paymentVouchers.id, input.voucherId));
    if (!orig) throw new BusinessRuleError("إذن الصرف غير موجود");
    await assertFiscalYearOpenById(tx, orig.fiscalYearId);
    if (!canTransitionVoucher(orig.status, "REVERSED")) {
      throw new BusinessRuleError("يمكن عمل قيد عكسي لأذون الصرف المدفوعة فقط");
    }

    const fyYear = getFiscalYearEnd();
    const revNumber = await nextDocumentNumber(tx, "FINANCE_REVERSAL", fyYear, "REV");
    const negAmount = new Decimal(orig.amount).negated().toFixed(2);

    const updatedOrig = await tx
      .update(paymentVouchers)
      .set({
        status: "REVERSED",
        statusReason: input.reason,
        version: sql`${paymentVouchers.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(paymentVouchers.id, orig.id), eq(paymentVouchers.version, input.version)))
      .returning({ id: paymentVouchers.id });

    if (updatedOrig.length === 0) {
      throw new BusinessRuleError("تم تعديل أو عكس إذن الصرف من جلسة أخرى — حدّث الصفحة");
    }

    const [reversal] = await tx
      .insert(paymentVouchers)
      .values({
        fiscalYearId: orig.fiscalYearId,
        number: revNumber,
        date: orig.date,
        payee: orig.payee,
        amount: negAmount,
        amountInWords: `قيد عكسي: ${orig.amountInWords}`,
        budgetLineId: orig.budgetLineId,
        activityId: orig.activityId,
        accountId: orig.accountId,
        workbookCategory: orig.workbookCategory,
        description: `قيد عكسي لإذن الصرف ${orig.number} — ${input.reason}`,
        method: orig.method,
        status: "PAID",
        statusReason: input.reason,
        reversedFromId: orig.id,
        paidById: session.user.id,
        paidAt: new Date(),
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "VOUCHER_REVERSED",
      entityType: "PaymentVoucher",
      entityId: orig.id,
      scope: "FINANCE",
      before: { status: orig.status },
      after: { status: "REVERSED", reversalId: reversal.id, reversalNumber: revNumber, reason: input.reason },
    });

    revalidatePath("/finance/vouchers");
    revalidatePath("/finance/accounts");
    revalidatePath("/finance/budget");
    return reversal;
  },
});

// ============================================================================
// Activity Plans (§14.5) & Workbook Mapping (§14.6) & Year Closing
// ============================================================================

export const createActivityAction = createAuthorizedAction({
  permission: "finance.budget.view",
  schema: createActivitySchema,
  handler: async ({ input, session, tx, audit }) => {
    const canEdit =
      session.permissions.has("finance.voucher.approve_final") ||
      session.permissions.has("finance.voucher.review_director") ||
      session.permissions.has("finance.voucher.review_treasurer");
    if (!canEdit) throw new BusinessRuleError("ليس لديك صلاحية إضافة أنشطة إلى الخطة السنوية");

    const fy = await requireOpenFiscalYear(tx);
    const plannedAmount = toMoneyString(input.plannedAmount);

    const [created] = await tx
      .insert(activities)
      .values({
        fiscalYearId: fy.id,
        budgetLineId: input.budgetLineId,
        name: input.name,
        ageGroup: input.ageGroup,
        beneficiariesMale: input.beneficiariesMale,
        beneficiariesFemale: input.beneficiariesFemale,
        location: input.location,
        plannedAmount,
        plannedMonth: input.plannedMonth,
        status: "PLANNED",
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "ACTIVITY_PLAN_CREATED",
      entityType: "Activity",
      entityId: created.id,
      scope: "FINANCE",
      after: { name: created.name, plannedAmount, budgetLineId: created.budgetLineId },
    });

    revalidatePath("/finance/activities");
    return created;
  },
});

export const updateActivityStatusAction = createAuthorizedAction({
  permission: "finance.budget.view",
  schema: updateActivityStatusSchema,
  handler: async ({ input, session, tx, audit }) => {
    const canEdit =
      session.permissions.has("finance.voucher.approve_final") ||
      session.permissions.has("finance.voucher.review_director") ||
      session.permissions.has("finance.voucher.review_treasurer");
    if (!canEdit) throw new BusinessRuleError("ليس لديك صلاحية تعديل حالة النشاط");

    const [before] = await tx
      .select()
      .from(activities)
      .where(eq(activities.id, input.activityId));
    if (!before) throw new BusinessRuleError("النشاط غير موجود");
    await assertFiscalYearOpenById(tx, before.fiscalYearId);

    await tx
      .update(activities)
      .set({ status: input.status, updatedAt: new Date() })
      .where(eq(activities.id, before.id));

    await audit({
      action: "ACTIVITY_STATUS_UPDATED",
      entityType: "Activity",
      entityId: before.id,
      scope: "FINANCE",
      before: { status: before.status },
      after: { status: input.status },
    });

    revalidatePath("/finance/activities");
  },
});

export const updateWorkbookMappingAction = createAuthorizedAction({
  permission: "finance.year.close",
  schema: updateWorkbookMappingSchema,
  handler: async ({ input, tx, audit }) => {
    const [before] = await tx
      .select()
      .from(workbookCategoryMappings)
      .where(eq(workbookCategoryMappings.id, input.mappingId));
    if (!before) throw new BusinessRuleError("بند الربط غير موجود");

    await tx
      .update(workbookCategoryMappings)
      .set({ budgetLineId: input.budgetLineId, updatedAt: new Date() })
      .where(eq(workbookCategoryMappings.id, before.id));

    await audit({
      action: "WORKBOOK_MAPPING_UPDATED",
      entityType: "WorkbookCategoryMapping",
      entityId: before.id,
      scope: "FINANCE",
      before: { budgetLineId: before.budgetLineId },
      after: { budgetLineId: input.budgetLineId },
    });

    revalidatePath("/finance/budget");
    revalidatePath("/finance/import");
  },
});

export const closeFiscalYearAction = createAuthorizedAction({
  permission: "finance.year.close",
  schema: closeFiscalYearSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [fy] = await tx
      .select()
      .from(fiscalYears)
      .where(eq(fiscalYears.id, input.fiscalYearId));
    if (!fy) throw new BusinessRuleError("السنة المالية غير موجودة");
    if (fy.status === "CLOSED") throw new BusinessRuleError("السنة المالية مغلقة بالفعل");

    const draftReceipts = await tx
      .select({ id: receipts.id })
      .from(receipts)
      .where(and(eq(receipts.fiscalYearId, fy.id), eq(receipts.status, "DRAFT")));
    if (draftReceipts.length > 0) {
      throw new BusinessRuleError(
        `لا يمكن إقفال السنة المالية لوجود ${draftReceipts.length} إيصال في حالة مسودة`,
      );
    }

    const pendingVouchers = await tx
      .select({ id: paymentVouchers.id })
      .from(paymentVouchers)
      .where(
        and(
          eq(paymentVouchers.fiscalYearId, fy.id),
          inArray(paymentVouchers.status, [
            "DRAFT",
            "SUBMITTED",
            "TREASURER_REVIEWED",
            "DIRECTOR_REVIEWED",
            "APPROVED",
          ]),
        ),
      );
    if (pendingVouchers.length > 0) {
      throw new BusinessRuleError(
        `لا يمكن إقفال السنة المالية لوجود ${pendingVouchers.length} إذن صرف غير منتهٍ`,
      );
    }

    await tx
      .update(fiscalYears)
      .set({ status: "CLOSED", updatedAt: new Date() })
      .where(eq(fiscalYears.id, fy.id));

    let nextFyName: string | null = null;
    if (input.createNextYear) {
      const startYear = Number(fy.startsAt.slice(0, 4)) + 1;
      const endYear = startYear + 1;
      nextFyName = `${startYear}/${endYear}`;
      await tx
        .insert(fiscalYears)
        .values({
          name: nextFyName,
          startsAt: `${startYear}-07-01`,
          endsAt: `${endYear}-06-30`,
          status: "OPEN",
          createdById: session.user.id,
        })
        .onConflictDoNothing();
    }

    await audit({
      action: "FISCAL_YEAR_CLOSED",
      entityType: "FiscalYear",
      entityId: fy.id,
      scope: "FINANCE",
      before: { status: "OPEN" },
      after: { status: "CLOSED", nextFyName },
    });

    revalidatePath("/finance/budget");
    revalidatePath("/finance");
  },
});

export const confirmExcelImportAction = createAuthorizedAction({
  permission: "finance.budget.view",
  schema: confirmExcelImportSchema,
  handler: async ({ input, session, tx, audit }) => {
    const canPostOrClose =
      session.permissions.has("finance.receipt.post") ||
      session.permissions.has("finance.year.close");
    const canImportType =
      (input.importType === "REVENUE" &&
        (session.permissions.has("finance.receipt.create") || canPostOrClose)) ||
      (input.importType === "EXPENSE" &&
        (session.permissions.has("finance.voucher.create") || canPostOrClose)) ||
      (input.importType === "OPENING_BALANCES" && canPostOrClose) ||
      (input.importType === "MEMBERS" && session.permissions.has("members.member.create"));

    if (!canImportType) {
      throw new BusinessRuleError("ليس لديك صلاحية تنفيذ هذا النوع من الاستيراد");
    }
    const fy = await requireOpenFiscalYear(tx);
    const fyYear = getFiscalYearEnd();
    let importedCount = 0;

    if (input.importType === "OPENING_BALANCES") {
      for (const row of input.rows) {
        const amt = toMoneyString(row.amount ?? "0");
        const [acc] = await tx
          .select()
          .from(accounts)
          .where(eq(accounts.name, row.partyOrPayer));
        if (acc) {
          await tx
            .update(accounts)
            .set({ openingBalance: amt, updatedAt: new Date() })
            .where(eq(accounts.id, acc.id));
        } else {
          await tx.insert(accounts).values({
            name: row.partyOrPayer,
            type: row.categoryName === "BANK" ? "BANK" : "CASH",
            openingBalance: amt,
            createdById: session.user.id,
          });
        }
        importedCount += 1;
      }
    } else if (input.importType === "MEMBERS") {
      if (!session.permissions.has("members.member.create")) {
        throw new BusinessRuleError("استيراد الأعضاء يتطلب صلاحية تسجيل العضويات");
      }
      const todayStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Cairo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());

      for (const row of input.rows) {
        if (!row.nationalId || !row.categoryId) continue;
        const parsed = parseEgyptianNationalId(row.nationalId);
        if (!parsed.ok) continue;

        const [dup] = await tx
          .select({ id: members.id })
          .from(members)
          .where(eq(members.nationalId, parsed.data.nationalId));
        if (dup) continue;

        const appNo = await nextDocumentNumber(tx, "MEMBER_APP", fyYear, "APP");
        const memNo = await nextDocumentNumber(tx, "MEMBER_NO", fyYear, "MEM");

        await tx.insert(members).values({
          applicationNo: appNo,
          memberNo: memNo,
          nationalId: parsed.data.nationalId,
          fullName: row.partyOrPayer,
          fullNameNormalized: normalizeArabic(row.partyOrPayer),
          birthDate: parsed.data.birthDate,
          gender: parsed.data.gender,
          phone: row.phone || "0000000000",
          address: row.address || "أبنوب - أسيوط",
          declarationAccepted: true,
          applicationDate: todayStr,
          categoryId: row.categoryId,
          status: "ACTIVE",
          createdById: session.user.id,
        });
        importedCount += 1;
      }
      revalidatePath("/members");
    } else if (input.importType === "REVENUE") {
      if (!input.accountId) throw new BusinessRuleError("اختر الحساب المستقبِل للإيرادات");
      for (const row of input.rows) {
        if (!row.budgetLineId || !row.amount) continue;
        const number = await nextDocumentNumber(tx, "FINANCE_RECEIPT", fyYear, "REC");
        const amt = toMoneyString(row.amount);
        await tx.insert(receipts).values({
          fiscalYearId: fy.id,
          number,
          date: row.date || fy.startsAt,
          payerName: row.partyOrPayer,
          amount: amt,
          amountInWords: tafqeetEgp(amt),
          purpose: row.description || `استيراد Excel — ${row.categoryName}`,
          budgetLineId: row.budgetLineId,
          accountId: input.accountId,
          workbookCategory: row.categoryName,
          method: "CASH",
          paperSerialNo: row.paperSerialNo || null,
          receiverName: session.user.fullName,
          status: "POSTED",
          postedById: session.user.id,
          postedAt: new Date(),
          createdById: session.user.id,
        });
        importedCount += 1;
      }
    } else if (input.importType === "EXPENSE") {
      if (!input.accountId) throw new BusinessRuleError("اختر حساب الصرف للمصروفات");
      for (const row of input.rows) {
        if (!row.budgetLineId || !row.amount) continue;
        const number = await nextDocumentNumber(tx, "FINANCE_VOUCHER", fyYear, "VCH");
        const amt = toMoneyString(row.amount);
        await tx.insert(paymentVouchers).values({
          fiscalYearId: fy.id,
          number,
          date: row.date || fy.startsAt,
          payee: row.partyOrPayer,
          amount: amt,
          amountInWords: tafqeetEgp(amt),
          budgetLineId: row.budgetLineId,
          accountId: input.accountId,
          workbookCategory: row.categoryName,
          description: row.description || `استيراد Excel — ${row.categoryName}`,
          method: "CASH",
          status: "PAID",
          paidById: session.user.id,
          paidAt: new Date(),
          createdById: session.user.id,
        });
        importedCount += 1;
      }
    }

    await audit({
      action: "FINANCE_EXCEL_IMPORTED",
      entityType: "FiscalYear",
      entityId: fy.id,
      scope: "FINANCE",
      after: { importType: input.importType, importedCount },
    });

    revalidatePath("/finance");
    revalidatePath("/finance/receipts");
    revalidatePath("/finance/vouchers");
    revalidatePath("/finance/budget");
    revalidatePath("/finance/accounts");
    return { importedCount };
  },
});
