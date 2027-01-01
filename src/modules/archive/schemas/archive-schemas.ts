import { z } from "zod";

export const createPartySchema = z.object({
  name: z.string().trim().min(2, "اسم الجهة مطلوب").max(150),
  type: z.enum([
    "MINISTRY",
    "DIRECTORATE",
    "GOVERNMENT",
    "CLUB_CENTER",
    "SUPPLIER",
    "INDIVIDUAL",
    "OTHER",
  ]),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(250).optional().nullable(),
});

export const togglePartyActiveSchema = z.object({
  partyId: z.string().uuid(),
  isActive: z.boolean(),
  reason: z.string().trim().min(3, "سبب التفعيل أو الإيقاف إلزامي").max(400),
});

export const createCorrespondenceSchema = z.object({
  direction: z.enum(["INCOMING", "OUTGOING"]),
  externalRef: z.string().trim().max(80).optional().nullable(),
  partyId: z.string().uuid("اختر الجهة"),
  subject: z.string().trim().min(3, "موضوع المراسلة مطلوب").max(300),
  summary: z.string().trim().max(2000).optional().nullable(),
  docDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ الخطاب غير صالح"),
  priority: z.enum(["NORMAL", "URGENT", "IMMEDIATE"]).default("NORMAL"),
  confidentiality: z.enum(["NORMAL", "CONFIDENTIAL"]).default("NORMAL"),
  dueAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable()
    .or(z.literal("")),
  replyToId: z.string().uuid().optional().nullable().or(z.literal("")),
});

export const annotateCorrespondenceSchema = z.object({
  correspondenceId: z.string().uuid(),
  version: z.number().int().positive(),
  annotation: z.string().trim().min(2, "نص التأشيرة مطلوب").max(1000),
});

export const referCorrespondenceSchema = z.object({
  correspondenceId: z.string().uuid(),
  version: z.number().int().positive(),
  toUserId: z.string().uuid("اختر الموظف المحال إليه"),
  note: z.string().trim().min(2, "تعليمات الإحالة مطلوبة").max(1000),
  dueAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable()
    .or(z.literal("")),
});

export const startCorrespondenceSchema = z.object({
  correspondenceId: z.string().uuid(),
  version: z.number().int().positive(),
});

export const completeReferralSchema = z.object({
  referralId: z.string().uuid(),
  completionNote: z.string().trim().min(2, "ملاحظة الإنجاز مطلوبة").max(1000),
});

export const closeCorrespondenceSchema = z.object({
  correspondenceId: z.string().uuid(),
  version: z.number().int().positive(),
  note: z.string().trim().min(2, "ملخص الإغلاق مطلوب").max(1000),
});

export const approveOutgoingSchema = z.object({
  correspondenceId: z.string().uuid(),
  version: z.number().int().positive(),
  comment: z.string().trim().max(500).optional().nullable(),
});

export const markOutgoingSentSchema = z.object({
  correspondenceId: z.string().uuid(),
  version: z.number().int().positive(),
  sentMethod: z.string().trim().min(2, "وسيلة الإرسال مطلوبة").max(120),
});

export const cancelCorrespondenceSchema = z.object({
  correspondenceId: z.string().uuid(),
  version: z.number().int().positive(),
  reason: z.string().trim().min(3, "سبب الإلغاء إلزامي للتدقيق").max(500),
});
