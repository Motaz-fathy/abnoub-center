import { z } from "zod";
import { calculateAgeYears, parseEgyptianNationalId } from "@/lib/egyptian-id";
import { isPositiveMoney } from "@/lib/money";

export const familyMemberInputSchema = z.object({
  name: z.string().trim().min(2, "اسم التابع مطلوب").max(100),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ الميلاد غير صالح"),
  relation: z.string().trim().min(2, "صلة القرابة مطلوبة").max(50),
});

export const guardianInputSchema = z.object({
  name: z.string().trim().min(3, "اسم ولي الأمر مطلوب").max(100),
  nationalId: z
    .string()
    .trim()
    .refine((v) => parseEgyptianNationalId(v).ok, {
      message: "الرقم القومي لولي الأمر غير صحيح (14 رقماً)",
    }),
  phone: z.string().trim().min(8, "رقم هاتف ولي الأمر مطلوب").max(20),
});

export const createMemberSchema = z
  .object({
    categoryId: z.string().uuid("اختر نوع العضوية"),
    isEgyptian: z.boolean().default(true),
    nationalId: z.string().trim().optional().nullable(),
    passportNo: z.string().trim().optional().nullable(),
    fullName: z.string().trim().min(3, "الاسم الرباعي مطلوب").max(120),
    birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ الميلاد غير صالح"),
    gender: z.enum(["MALE", "FEMALE"]),
    job: z.string().trim().max(100).optional().nullable(),
    address: z.string().trim().min(4, "العنوان مطلوب").max(250),
    workplace: z.string().trim().max(120).optional().nullable(),
    syndicateMembership: z.string().trim().max(100).optional().nullable(),
    otherClubMembership: z.string().trim().max(100).optional().nullable(),
    phone: z.string().trim().min(8, "رقم المحمول مطلوب").max(20),
    homePhone: z.string().trim().max(20).optional().nullable(),
    workPhone: z.string().trim().max(20).optional().nullable(),
    district: z.string().trim().max(80).optional().nullable(),
    governorate: z.string().trim().max(80).optional().nullable(),
    supportedActivities: z.array(z.enum(["sports", "social", "cultural"])).default([]),
    favoriteHobby: z.string().trim().max(80).optional().nullable(),
    favoriteGame: z.string().trim().max(80).optional().nullable(),
    formerWorkingMemberNo: z.string().trim().max(50).optional().nullable(),
    declarationAccepted: z.literal(true, {
      message: "يجب قبول الإقرار لتسجيل الطلب",
    }),
    applicationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    guardian: guardianInputSchema.optional().nullable(),
    familyMembers: z.array(familyMemberInputSchema).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.isEgyptian) {
      if (!data.nationalId) {
        ctx.addIssue({
          code: "custom",
          path: ["nationalId"],
          message: "الرقم القومي مطلوب للمصريين",
        });
      } else {
        const parsed = parseEgyptianNationalId(data.nationalId);
        if (!parsed.ok) {
          ctx.addIssue({
            code: "custom",
            path: ["nationalId"],
            message: parsed.error,
          });
        }
      }
    } else if (!data.passportNo || data.passportNo.length < 5) {
      ctx.addIssue({
        code: "custom",
        path: ["passportNo"],
        message: "رقم جواز السفر مطلوب لغير المصريين",
      });
    }

    const age = calculateAgeYears(data.birthDate);
    if (age < 18 && !data.guardian) {
      ctx.addIssue({
        code: "custom",
        path: ["guardian"],
        message: "بيانات ولي الأمر وإقراره إلزامية لمن هم دون 18 عاماً",
      });
    }
  });

export const memberWorkflowDecisionSchema = z.object({
  memberId: z.string().uuid(),
  version: z.number().int().positive(),
  comment: z.string().trim().max(500).optional().nullable(),
});

export const rejectMemberSchema = z.object({
  memberId: z.string().uuid(),
  version: z.number().int().positive(),
  reason: z.string().trim().min(3, "سبب الرفض إلزامي").max(500),
});

export const activateMemberSchema = z.object({
  memberId: z.string().uuid(),
  version: z.number().int().positive(),
  paperReceiptNo: z.string().trim().min(1, "رقم الإيصال الورقي مطلوب").max(60),
});

export const renewSubscriptionSchema = z.object({
  memberId: z.string().uuid(),
  paperReceiptNo: z.string().trim().min(1, "رقم الإيصال الورقي مطلوب").max(60),
});

export const suspendMemberSchema = z.object({
  memberId: z.string().uuid(),
  version: z.number().int().positive(),
  suspend: z.boolean(),
  reason: z.string().trim().min(3, "السبب إلزامي للتدقيق").max(500),
});

export const updateCategorySchema = z.object({
  id: z.string().uuid(),
  nameAr: z.string().trim().min(2).max(80),
  fee: z
    .string()
    .trim()
    .refine((v) => isPositiveMoney(v), { message: "قيمة الرسم يجب أن تكون رقماً موجباً" }),
  durationMonths: z.number().int().min(1).max(60),
  minAge: z.number().int().min(1).max(100),
  maxAge: z.number().int().min(1).max(100).nullable(),
});

export const toggleDocumentRequirementSchema = z.object({
  id: z.string().uuid(),
  required: z.boolean(),
});
