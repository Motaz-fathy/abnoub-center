import { z } from "zod";
import { isPositiveMoney } from "@/lib/money";

export const createAccountSchema = z.object({
  name: z.string().trim().min(2, "اسم الحساب مطلوب").max(120),
  type: z.enum(["CASH", "BANK"]),
  purpose: z.string().trim().max(200).optional().nullable(),
  openingBalance: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Number(v)) && Number(v) >= 0, {
      message: "الرصيد الافتتاحي يجب أن يكون صفراً أو موجباً",
    }),
});

export const createReceiptSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ الإيصال غير صالح"),
  payerName: z.string().trim().min(2, "اسم الدافع مطلوب").max(150),
  memberId: z.string().uuid().optional().nullable().or(z.literal("")),
  amount: z
    .string()
    .trim()
    .refine((v) => isPositiveMoney(v), { message: "المبلغ يجب أن يكون موجباً" }),
  purpose: z.string().trim().min(3, "البيان / الغرض مطلوب").max(300),
  budgetLineId: z.string().uuid("اختر بند الإيراد"),
  accountId: z.string().uuid("اختر الحساب / الخزينة"),
  workbookCategory: z.string().trim().max(120).optional().nullable(),
  method: z.enum(["CASH", "BANK_TRANSFER", "CHECK"]).default("CASH"),
  paperSerialNo: z.string().trim().min(1, "رقم الإيصال الورقي المسلسل مطلوب").max(60),
  receiverName: z.string().trim().min(2, "اسم المستلم مطلوب").max(120),
});

export const postReceiptSchema = z.object({
  receiptId: z.string().uuid(),
  version: z.number().int().positive(),
  activateLinkedMember: z.boolean().optional(),
});

export const reverseReceiptSchema = z.object({
  receiptId: z.string().uuid(),
  version: z.number().int().positive(),
  reason: z.string().trim().min(3, "سبب القيد العكسي إلزامي").max(500),
});

export const cancelReceiptSchema = z.object({
  receiptId: z.string().uuid(),
  version: z.number().int().positive(),
  reason: z.string().trim().min(3, "سبب الإلغاء إلزامي").max(500),
});

export const createVoucherSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ الإذن غير صالح"),
  payee: z.string().trim().min(2, "اسم المستفيد مطلوب").max(150),
  amount: z
    .string()
    .trim()
    .refine((v) => isPositiveMoney(v), { message: "المبلغ يجب أن يكون موجباً" }),
  budgetLineId: z.string().uuid("اختر بند الميزانية"),
  activityId: z.string().uuid().optional().nullable().or(z.literal("")),
  accountId: z.string().uuid("اختر حساب الصرف"),
  workbookCategory: z.string().trim().max(120).optional().nullable(),
  description: z.string().trim().min(3, "بيان الصرف مطلوب").max(500),
  method: z.enum(["CASH", "BANK_TRANSFER", "CHECK"]).default("CASH"),
});

export const voucherStepSchema = z.object({
  voucherId: z.string().uuid(),
  version: z.number().int().positive(),
  comment: z.string().trim().max(500).optional().nullable(),
  overrunApproved: z.boolean().optional(),
});

export const returnOrCancelVoucherSchema = z.object({
  voucherId: z.string().uuid(),
  version: z.number().int().positive(),
  reason: z.string().trim().min(3, "الملاحظة / السبب إلزامي").max(500),
});

export const reverseVoucherSchema = z.object({
  voucherId: z.string().uuid(),
  version: z.number().int().positive(),
  reason: z.string().trim().min(3, "سبب القيد العكسي إلزامي").max(500),
});

export const createActivitySchema = z.object({
  budgetLineId: z.string().uuid("اختر بند التوزيع"),
  name: z.string().trim().min(3, "اسم النشاط مطلوب").max(200),
  ageGroup: z.enum(["VANGUARDS", "YOUTH", "FAMILY", "ALL"]),
  beneficiariesMale: z.number().int().min(0),
  beneficiariesFemale: z.number().int().min(0),
  location: z.string().trim().min(2, "مكان التنفيذ مطلوب").max(150),
  plannedAmount: z
    .string()
    .trim()
    .refine((v) => isPositiveMoney(v), { message: "المبلغ المخطط يجب أن يكون موجباً" }),
  plannedMonth: z.number().int().min(1).max(12),
});

export const updateActivityStatusSchema = z.object({
  activityId: z.string().uuid(),
  status: z.enum(["PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]),
});

export const updateWorkbookMappingSchema = z.object({
  mappingId: z.string().uuid(),
  budgetLineId: z.string().uuid(),
});

export const closeFiscalYearSchema = z.object({
  fiscalYearId: z.string().uuid(),
  createNextYear: z.boolean().default(true),
});

export const updateAccountSchema = z.object({
  accountId: z.string().uuid(),
  name: z.string().trim().min(2, "اسم الحساب مطلوب").max(120),
  purpose: z.string().trim().max(200).optional().nullable(),
  openingBalance: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Number(v)) && Number(v) >= 0, {
      message: "الرصيد الافتتاحي يجب أن يكون صفراً أو موجباً",
    }),
  isActive: z.boolean(),
});

export const confirmExcelImportSchema = z.object({
  importType: z.enum(["REVENUE", "EXPENSE", "OPENING_BALANCES", "MEMBERS"]),
  accountId: z.string().uuid().optional(),
  rows: z
    .array(
      z.object({
        date: z.string().optional(),
        partyOrPayer: z.string().min(1),
        categoryName: z.string().min(1),
        amount: z.string().optional(),
        paperSerialNo: z.string().optional().nullable(),
        description: z.string().optional().nullable(),
        budgetLineId: z.string().uuid().optional(),
        // Member import fields
        nationalId: z.string().optional().nullable(),
        phone: z.string().optional().nullable(),
        address: z.string().optional().nullable(),
        categoryId: z.string().uuid().optional(),
      }),
    )
    .min(1, "لا توجد صفوف صالحة للاستيراد"),
});
