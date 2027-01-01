import { z } from "zod";
import { validatePasswordPolicy } from "@/lib/password-policy";
import { normalizeUsername, USERNAME_REGEX, USERNAME_RULE_MESSAGE } from "@/lib/username";

const passwordField = z.string().superRefine((val, ctx) => {
  const err = validatePasswordPolicy(val);
  if (err) ctx.addIssue({ code: "custom", message: err });
});

const usernameField = z
  .string()
  .transform((v) => normalizeUsername(v))
  .refine((v) => USERNAME_REGEX.test(v), USERNAME_RULE_MESSAGE);

export const loginSchema = z.object({
  username: z.string().trim().min(2, "اسم المستخدم مطلوب"),
  password: z.string().min(1, "كلمة المرور مطلوبة"),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "كلمة المرور الحالية مطلوبة"),
    newPassword: passwordField,
    confirmPassword: z.string().min(1, "تأكيد كلمة المرور مطلوب"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "كلمتا المرور غير متطابقتين",
    path: ["confirmPassword"],
  });

export const createUserSchema = z.object({
  username: usernameField,
  fullName: z.string().trim().min(3, "الاسم الكامل مطلوب").max(100),
  password: passwordField,
  roleIds: z.array(z.string().uuid()).min(1, "يجب اختيار دور واحد على الأقل"),
});

export const updateUserSchema = z.object({
  userId: z.string().uuid(),
  fullName: z.string().trim().min(3, "الاسم الكامل مطلوب").max(100),
  username: usernameField,
  version: z.number().int().positive(),
});

export const deleteUserSchema = z.object({
  userId: z.string().uuid(),
  reason: z.string().trim().min(3, "سبب الحذف مطلوب"),
});

export const assignRolesSchema = z.object({
  userId: z.string().uuid(),
  roleIds: z.array(z.string().uuid()).min(1, "يجب اختيار دور واحد على الأقل"),
});

export const toggleUserActiveSchema = z.object({
  userId: z.string().uuid(),
  isActive: z.boolean(),
  reason: z.string().trim().min(3, "سبب التفعيل أو الإيقاف مطلوب"),
});

export const resetUserPasswordSchema = z.object({
  userId: z.string().uuid(),
  newPassword: passwordField,
});

export const toggleRolePermissionSchema = z.object({
  roleId: z.string().uuid(),
  permissionId: z.string().uuid(),
  enabled: z.boolean(),
});

export const createDelegationSchema = z
  .object({
    toUserId: z.string().uuid("اختر المفوَّض إليه"),
    permissionKey: z.string().min(3, "اختر الصلاحية"),
    startsAt: z.string().min(1, "تاريخ البداية مطلوب"),
    endsAt: z.string().min(1, "تاريخ النهاية مطلوب"),
    reason: z.string().trim().min(3, "سبب التفويض مطلوب"),
  })
  .refine((d) => new Date(d.endsAt) > new Date(d.startsAt), {
    message: "تاريخ النهاية يجب أن يكون بعد تاريخ البداية",
    path: ["endsAt"],
  });

export const revokeDelegationSchema = z.object({
  delegationId: z.string().uuid(),
});

export const updateSettingSchema = z.object({
  key: z.string().min(1),
  value: z.string().min(1, "القيمة مطلوبة"),
});
