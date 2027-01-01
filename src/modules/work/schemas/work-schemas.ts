import { z } from "zod";

export const createMeetingSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ الاجتماع غير صالح"),
  title: z.string().trim().min(3, "عنوان الاجتماع مطلوب").max(200),
  agenda: z.string().trim().min(3, "جدول الأعمال مطلوب").max(4000),
});

export const updateMeetingStatusSchema = z.object({
  meetingId: z.string().uuid(),
  status: z.enum(["SCHEDULED", "HELD", "CLOSED"]),
});

export const createDecisionSchema = z.object({
  meetingId: z.string().uuid(),
  text: z.string().trim().min(5, "نص القرار مطلوب").max(2000),
});

export const updateDecisionStatusSchema = z.object({
  decisionId: z.string().uuid(),
  status: z.enum(["OPEN", "IN_PROGRESS", "IMPLEMENTED", "CANCELLED"]),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(3, "عنوان المهمة مطلوب").max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  decisionId: z.string().uuid().optional().nullable().or(z.literal("")),
  assigneeId: z.string().uuid("اختر الموظف المكلَّف"),
  dueAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable()
    .or(z.literal("")),
  priority: z.enum(["NORMAL", "URGENT", "IMMEDIATE"]).default("NORMAL"),
});

export const taskTransitionSchema = z.object({
  taskId: z.string().uuid(),
  version: z.number().int().positive(),
});

export const returnTaskSchema = z.object({
  taskId: z.string().uuid(),
  version: z.number().int().positive(),
  comment: z.string().trim().min(3, "ملاحظة الإرجاع إلزامية").max(1000),
});

export const addCommentSchema = z.object({
  entityType: z.enum(["TASK", "DECISION"]),
  entityId: z.string().uuid(),
  text: z.string().trim().min(1, "التعليق مطلوب").max(1500),
});

export const markNotificationReadSchema = z.object({
  notificationId: z.string().uuid(),
});
