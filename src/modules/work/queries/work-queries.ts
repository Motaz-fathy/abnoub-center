import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  boardMeetings,
  comments,
  decisions,
  notifications,
  tasks,
  users,
} from "@/db/schema";
import { isTaskOverdue } from "@/modules/work/policies/work-policy";

export async function listTasksQuery(params?: { assigneeId?: string; status?: string }) {
  const rows = await db
    .select({
      task: tasks,
      assigneeName: users.fullName,
      decisionNumber: decisions.number,
    })
    .from(tasks)
    .innerJoin(users, eq(tasks.assigneeId, users.id))
    .leftJoin(decisions, eq(tasks.decisionId, decisions.id))
    .orderBy(desc(tasks.createdAt));

  const activeUsers = await db
    .select({ id: users.id, fullName: users.fullName, username: users.username })
    .from(users)
    .where(eq(users.isActive, true));

  const filtered = rows.filter((r) => {
    if (params?.assigneeId && r.task.assigneeId !== params.assigneeId) return false;
    if (params?.status && params.status !== "ALL" && r.task.status !== params.status) return false;
    return true;
  });

  return {
    items: filtered.map((r) => ({
      ...r.task,
      assigneeName: r.assigneeName,
      decisionNumber: r.decisionNumber,
      isOverdue: isTaskOverdue(r.task.dueAt, r.task.status),
    })),
    activeUsers,
  };
}

export async function getTaskDetailQuery(taskId: string) {
  const [row] = await db
    .select({
      task: tasks,
      assigneeName: users.fullName,
      decisionNumber: decisions.number,
      decisionText: decisions.text,
    })
    .from(tasks)
    .innerJoin(users, eq(tasks.assigneeId, users.id))
    .leftJoin(decisions, eq(tasks.decisionId, decisions.id))
    .where(eq(tasks.id, taskId));
  if (!row) return null;

  const taskComments = await db
    .select({
      id: comments.id,
      text: comments.text,
      createdAt: comments.createdAt,
      userName: users.fullName,
    })
    .from(comments)
    .innerJoin(users, eq(comments.userId, users.id))
    .where(and(eq(comments.entityType, "TASK"), eq(comments.entityId, taskId)))
    .orderBy(asc(comments.createdAt));

  return {
    task: {
      ...row.task,
      assigneeName: row.assigneeName,
      decisionNumber: row.decisionNumber,
      decisionText: row.decisionText,
      isOverdue: isTaskOverdue(row.task.dueAt, row.task.status),
    },
    comments: taskComments,
  };
}

export async function listMeetingsWithDecisionsQuery() {
  const meetingRows = await db
    .select()
    .from(boardMeetings)
    .orderBy(desc(boardMeetings.date));

  const decisionRows = await db
    .select()
    .from(decisions)
    .orderBy(asc(decisions.number));

  const taskRows = await db
    .select({
      id: tasks.id,
      decisionId: tasks.decisionId,
      status: tasks.status,
      title: tasks.title,
    })
    .from(tasks);

  const activeUsers = await db
    .select({ id: users.id, fullName: users.fullName, username: users.username })
    .from(users)
    .where(eq(users.isActive, true));

  const tasksByDecision = new Map<string, { id: string; title: string; status: string }[]>();
  for (const t of taskRows) {
    if (!t.decisionId) continue;
    const list = tasksByDecision.get(t.decisionId) ?? [];
    list.push({ id: t.id, title: t.title, status: t.status });
    tasksByDecision.set(t.decisionId, list);
  }

  return {
    meetings: meetingRows.map((m) => ({
      ...m,
      decisions: decisionRows
        .filter((d) => d.meetingId === m.id)
        .map((d) => ({
          ...d,
          linkedTasks: tasksByDecision.get(d.id) ?? [],
        })),
    })),
    activeUsers,
  };
}

export async function listUserNotificationsQuery(userId: string) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(15);
}
