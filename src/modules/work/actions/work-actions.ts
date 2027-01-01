"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { boardMeetings, comments, decisions, notifications, tasks } from "@/db/schema";
import { BusinessRuleError, createAuthorizedAction } from "@/lib/action-wrapper";
import { getFiscalYearEnd } from "@/lib/dates";
import { nextDocumentNumber } from "@/lib/numbering";
import { canTransitionTask } from "@/modules/work/policies/work-policy";
import {
  addCommentSchema,
  createDecisionSchema,
  createMeetingSchema,
  createTaskSchema,
  markNotificationReadSchema,
  returnTaskSchema,
  taskTransitionSchema,
  updateDecisionStatusSchema,
  updateMeetingStatusSchema,
} from "@/modules/work/schemas/work-schemas";
import { z } from "zod";

export const createMeetingAction = createAuthorizedAction({
  permission: "work.meeting.manage",
  schema: createMeetingSchema,
  handler: async ({ input, session, tx, audit }) => {
    const fyEnd = getFiscalYearEnd(new Date(`${input.date}T12:00:00Z`));
    const number = await nextDocumentNumber(tx, "BOARD_MEETING", fyEnd, "MTG");

    const [created] = await tx
      .insert(boardMeetings)
      .values({
        number,
        date: input.date,
        title: input.title,
        agenda: input.agenda,
        status: "SCHEDULED",
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "BOARD_MEETING_CREATED",
      entityType: "BoardMeeting",
      entityId: created.id,
      scope: "WORK",
      after: { number, title: created.title, date: created.date },
    });

    revalidatePath("/work/meetings");
    return created;
  },
});

export const updateMeetingStatusAction = createAuthorizedAction({
  permission: "work.meeting.manage",
  schema: updateMeetingStatusSchema,
  handler: async ({ input, tx, audit }) => {
    const [before] = await tx
      .select()
      .from(boardMeetings)
      .where(eq(boardMeetings.id, input.meetingId));
    if (!before) throw new BusinessRuleError("الاجتماع غير موجود");

    await tx
      .update(boardMeetings)
      .set({ status: input.status, updatedAt: new Date() })
      .where(eq(boardMeetings.id, before.id));

    await audit({
      action: "BOARD_MEETING_STATUS_UPDATED",
      entityType: "BoardMeeting",
      entityId: before.id,
      scope: "WORK",
      before: { status: before.status },
      after: { status: input.status },
    });

    revalidatePath("/work/meetings");
  },
});

export const createDecisionAction = createAuthorizedAction({
  permission: "work.decision.create",
  schema: createDecisionSchema,
  handler: async ({ input, session, tx, audit }) => {
    const fyEnd = getFiscalYearEnd();
    const number = await nextDocumentNumber(tx, "BOARD_DECISION", fyEnd, "DEC");

    const [created] = await tx
      .insert(decisions)
      .values({
        meetingId: input.meetingId,
        number,
        text: input.text,
        status: "OPEN",
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "BOARD_DECISION_CREATED",
      entityType: "Decision",
      entityId: created.id,
      scope: "WORK",
      after: { number, meetingId: input.meetingId, text: input.text },
    });

    revalidatePath("/work/meetings");
    return created;
  },
});

export const updateDecisionStatusAction = createAuthorizedAction({
  permission: "work.decision.create",
  schema: updateDecisionStatusSchema,
  handler: async ({ input, tx, audit }) => {
    const [before] = await tx
      .select()
      .from(decisions)
      .where(eq(decisions.id, input.decisionId));
    if (!before) throw new BusinessRuleError("القرار غير موجود");

    await tx
      .update(decisions)
      .set({ status: input.status, updatedAt: new Date() })
      .where(eq(decisions.id, before.id));

    await audit({
      action: "BOARD_DECISION_STATUS_UPDATED",
      entityType: "Decision",
      entityId: before.id,
      scope: "WORK",
      before: { status: before.status },
      after: { status: input.status },
    });

    revalidatePath("/work/meetings");
  },
});

export const createTaskAction = createAuthorizedAction({
  permission: "work.task.view",
  schema: createTaskSchema,
  handler: async ({ input, session, tx, audit }) => {
    const canCreate =
      session.permissions.has("work.task.create") ||
      session.permissions.has("work.task.assign");
    if (!canCreate) throw new BusinessRuleError("ليس لديك صلاحية إنشاء أو توزيع المهام");

    const decisionId = input.decisionId ? input.decisionId : null;
    const [created] = await tx
      .insert(tasks)
      .values({
        title: input.title,
        description: input.description || null,
        decisionId,
        assigneeId: input.assigneeId,
        dueAt: input.dueAt ? input.dueAt : null,
        priority: input.priority,
        status: "NEW",
        createdById: session.user.id,
      })
      .returning();

    if (decisionId) {
      await tx
        .update(decisions)
        .set({ status: "IN_PROGRESS", updatedAt: new Date() })
        .where(and(eq(decisions.id, decisionId), eq(decisions.status, "OPEN")));
    }

    await tx.insert(notifications).values({
      entityType: "TASK",
      entityId: created.id,
      userId: input.assigneeId,
      title: "تم إسناد مهمة جديدة إليك",
      text: `${created.title}${created.dueAt ? ` (الاستحقاق: ${created.dueAt})` : ""}`,
      createdById: session.user.id,
    });

    await audit({
      action: "TASK_CREATED",
      entityType: "Task",
      entityId: created.id,
      scope: "WORK",
      after: { title: created.title, assigneeId: created.assigneeId, decisionId },
    });

    revalidatePath("/work");
    revalidatePath("/work/meetings");
    return created;
  },
});

export const startTaskAction = createAuthorizedAction({
  permission: "work.task.view",
  schema: taskTransitionSchema,
  handler: async ({ input, session, tx, audit }) => {
    const canOperate =
      session.permissions.has("work.task.update_own") ||
      session.permissions.has("work.task.assign");
    if (!canOperate) throw new BusinessRuleError("ليس لديك صلاحية تحديث حالة المهام");
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, input.taskId));
    if (!task) throw new BusinessRuleError("المهمة غير موجودة");
    if (task.assigneeId !== session.user.id && !session.permissions.has("work.task.assign")) {
      throw new BusinessRuleError("يمكن بدء المهمة بواسطة المكلَّف بها فقط");
    }
    if (!canTransitionTask(task.status, "IN_PROGRESS")) {
      throw new BusinessRuleError("لا يمكن بدء المهمة في حالتها الحالية");
    }

    const updated = await tx
      .update(tasks)
      .set({
        status: "IN_PROGRESS",
        version: sql`${tasks.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.id, task.id), eq(tasks.version, input.version)))
      .returning();
    if (updated.length === 0) throw new BusinessRuleError("تم تعديل المهمة من جلسة أخرى");

    await audit({
      action: "TASK_STARTED",
      entityType: "Task",
      entityId: task.id,
      scope: "WORK",
      before: { status: task.status },
      after: { status: "IN_PROGRESS" },
    });

    revalidatePath("/work");
    revalidatePath(`/work/tasks/${task.id}`);
  },
});

export const completeTaskAction = createAuthorizedAction({
  permission: "work.task.view",
  schema: taskTransitionSchema,
  handler: async ({ input, session, tx, audit }) => {
    const canOperate =
      session.permissions.has("work.task.update_own") ||
      session.permissions.has("work.task.assign");
    if (!canOperate) throw new BusinessRuleError("ليس لديك صلاحية تحديث حالة المهام");
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, input.taskId));
    if (!task) throw new BusinessRuleError("المهمة غير موجودة");
    if (task.assigneeId !== session.user.id && !session.permissions.has("work.task.assign")) {
      throw new BusinessRuleError("يمكن إنجاز المهمة بواسطة المكلَّف بها فقط");
    }
    if (!canTransitionTask(task.status, "DONE")) {
      throw new BusinessRuleError("يجب أن تكون المهمة «قيد التنفيذ» قبل تسجيل إنجازها");
    }

    const updated = await tx
      .update(tasks)
      .set({
        status: "DONE",
        version: sql`${tasks.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.id, task.id), eq(tasks.version, input.version)))
      .returning();
    if (updated.length === 0) throw new BusinessRuleError("تم تعديل المهمة من جلسة أخرى");

    if (task.createdById && task.createdById !== session.user.id) {
      await tx.insert(notifications).values({
        entityType: "TASK",
        entityId: task.id,
        userId: task.createdById,
        title: "تم إنجاز مهمة بانتظار التحقق",
        text: task.title,
        createdById: session.user.id,
      });
    }

    await audit({
      action: "TASK_COMPLETED",
      entityType: "Task",
      entityId: task.id,
      scope: "WORK",
      before: { status: task.status },
      after: { status: "DONE" },
    });

    revalidatePath("/work");
    revalidatePath(`/work/tasks/${task.id}`);
  },
});

export const verifyTaskAction = createAuthorizedAction({
  permission: "work.task.view",
  schema: taskTransitionSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, input.taskId));
    if (!task) throw new BusinessRuleError("المهمة غير موجودة");

    const canVerify =
      task.createdById === session.user.id || session.permissions.has("work.task.follow");
    if (!canVerify) {
      throw new BusinessRuleError("التحقق من إنجاز المهمة مقصور على منشئها أو صاحب صلاحية المتابعة");
    }
    if (!canTransitionTask(task.status, "VERIFIED")) {
      throw new BusinessRuleError("يمكن التحقق من المهام في حالة «منجزة» فقط");
    }

    const updated = await tx
      .update(tasks)
      .set({
        status: "VERIFIED",
        verifiedById: session.user.id,
        verifiedAt: new Date(),
        returnComment: null,
        version: sql`${tasks.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.id, task.id), eq(tasks.version, input.version)))
      .returning();
    if (updated.length === 0) throw new BusinessRuleError("تم تعديل المهمة من جلسة أخرى");

    await tx.insert(notifications).values({
      entityType: "TASK",
      entityId: task.id,
      userId: task.assigneeId,
      title: "تم التحقق واعتماد مهمتك",
      text: task.title,
      createdById: session.user.id,
    });

    await audit({
      action: "TASK_VERIFIED",
      entityType: "Task",
      entityId: task.id,
      scope: "WORK",
      before: { status: task.status },
      after: { status: "VERIFIED" },
    });

    revalidatePath("/work");
    revalidatePath(`/work/tasks/${task.id}`);
  },
});

export const returnTaskAction = createAuthorizedAction({
  permission: "work.task.view",
  schema: returnTaskSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, input.taskId));
    if (!task) throw new BusinessRuleError("المهمة غير موجودة");

    const canReturn =
      task.createdById === session.user.id || session.permissions.has("work.task.follow");
    if (!canReturn) throw new BusinessRuleError("ليس لديك صلاحية إرجاع المهمة");
    if (!canTransitionTask(task.status, "IN_PROGRESS")) {
      throw new BusinessRuleError("يمكن إرجاع المهام في حالة «منجزة» فقط");
    }

    const updated = await tx
      .update(tasks)
      .set({
        status: "IN_PROGRESS",
        returnComment: input.comment,
        version: sql`${tasks.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.id, task.id), eq(tasks.version, input.version)))
      .returning();
    if (updated.length === 0) throw new BusinessRuleError("تم تعديل المهمة من جلسة أخرى");

    await tx.insert(notifications).values({
      entityType: "TASK",
      entityId: task.id,
      userId: task.assigneeId,
      title: "تم إرجاع مهمة بملاحظة",
      text: `${task.title}: ${input.comment}`,
      createdById: session.user.id,
    });

    await audit({
      action: "TASK_RETURNED",
      entityType: "Task",
      entityId: task.id,
      scope: "WORK",
      before: { status: task.status },
      after: { status: "IN_PROGRESS", comment: input.comment },
    });

    revalidatePath("/work");
    revalidatePath(`/work/tasks/${task.id}`);
  },
});

export const addCommentAction = createAuthorizedAction({
  permission: "work.task.view",
  schema: addCommentSchema,
  handler: async ({ input, session, tx, audit }) => {
    const canComment =
      session.permissions.has("work.task.update_own") ||
      session.permissions.has("work.task.follow") ||
      session.permissions.has("work.task.create") ||
      session.permissions.has("work.task.assign");
    if (!canComment) {
      throw new BusinessRuleError("حساب المراجع للقراءة فقط ولا يمكنه إضافة تعليقات");
    }
    const [created] = await tx
      .insert(comments)
      .values({
        entityType: input.entityType,
        entityId: input.entityId,
        userId: session.user.id,
        text: input.text,
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "WORK_COMMENT_ADDED",
      entityType: input.entityType,
      entityId: input.entityId,
      scope: "WORK",
      after: { commentId: created.id },
    });

    if (input.entityType === "TASK") {
      revalidatePath(`/work/tasks/${input.entityId}`);
    }
    return created;
  },
});

export const markNotificationReadAction = createAuthorizedAction({
  schema: markNotificationReadSchema,
  handler: async ({ input, session, tx }) => {
    await tx
      .update(notifications)
      .set({ readAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(notifications.id, input.notificationId),
          eq(notifications.userId, session.user.id),
        ),
      );
    revalidatePath("/");
  },
});

export const markAllNotificationsReadAction = createAuthorizedAction({
  schema: z.object({}),
  handler: async ({ session, tx }) => {
    await tx
      .update(notifications)
      .set({ readAt: new Date(), updatedAt: new Date() })
      .where(and(eq(notifications.userId, session.user.id), isNull(notifications.readAt)));
    revalidatePath("/");
  },
});
