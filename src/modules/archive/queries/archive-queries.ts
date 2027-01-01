import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { correspondences, files, parties, referrals, users } from "@/db/schema";
import type { AuthSession } from "@/lib/auth";
import { normalizeArabic } from "@/lib/arabic";
import {
  canViewConfidentialRole,
  isCorrespondenceOverdue,
} from "@/modules/archive/policies/archive-policy";

export async function listCorrespondencesQuery(
  session: AuthSession,
  params: {
    direction?: "ALL" | "INCOMING" | "OUTGOING";
    status?: string;
    priority?: string;
    partyId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  },
) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 15));
  const offset = (page - 1) * pageSize;

  const conditions = [];

  // Enforce confidential letter visibility on server
  if (!canViewConfidentialRole(session.roleKeys)) {
    const referredRows = await db
      .select({ id: referrals.correspondenceId })
      .from(referrals)
      .where(eq(referrals.toUserId, session.user.id));
    const referredIds = referredRows.map((r) => r.id);

    conditions.push(
      or(
        eq(correspondences.confidentiality, "NORMAL"),
        eq(correspondences.createdById, session.user.id),
        ...(referredIds.length > 0 ? [inArray(correspondences.id, referredIds)] : []),
      ),
    );
  }

  if (params.direction && params.direction !== "ALL") {
    conditions.push(eq(correspondences.direction, params.direction));
  }
  if (params.status && params.status !== "ALL") {
    conditions.push(eq(correspondences.status, params.status));
  }
  if (params.priority && params.priority !== "ALL") {
    conditions.push(eq(correspondences.priority, params.priority));
  }
  if (params.partyId && params.partyId !== "ALL") {
    conditions.push(eq(correspondences.partyId, params.partyId));
  }
  if (params.search?.trim()) {
    const raw = `%${params.search.trim()}%`;
    const norm = `%${normalizeArabic(params.search.trim())}%`;
    conditions.push(
      or(
        ilike(correspondences.subjectNormalized, norm),
        ilike(correspondences.number, raw),
        ilike(correspondences.externalRef, raw),
        ilike(parties.nameNormalized, norm),
      ),
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(correspondences)
    .innerJoin(parties, eq(correspondences.partyId, parties.id))
    .where(whereClause);

  const rows = await db
    .select({
      id: correspondences.id,
      number: correspondences.number,
      direction: correspondences.direction,
      externalRef: correspondences.externalRef,
      subject: correspondences.subject,
      docDate: correspondences.docDate,
      registeredAt: correspondences.registeredAt,
      priority: correspondences.priority,
      confidentiality: correspondences.confidentiality,
      dueAt: correspondences.dueAt,
      status: correspondences.status,
      partyName: parties.name,
    })
    .from(correspondences)
    .innerJoin(parties, eq(correspondences.partyId, parties.id))
    .where(whereClause)
    .orderBy(desc(correspondences.registeredAt))
    .limit(pageSize)
    .offset(offset);

  // Summary counts
  const allMeta = await db
    .select({
      direction: correspondences.direction,
      status: correspondences.status,
      dueAt: correspondences.dueAt,
    })
    .from(correspondences);

  let incomingCount = 0;
  let outgoingCount = 0;
  let overdueCount = 0;
  let openCount = 0;
  for (const row of allMeta) {
    if (row.direction === "INCOMING") incomingCount += 1;
    else outgoingCount += 1;
    if (isCorrespondenceOverdue(row.dueAt, row.status)) overdueCount += 1;
    if (row.status !== "CLOSED" && row.status !== "SENT" && row.status !== "CANCELLED") {
      openCount += 1;
    }
  }

  return {
    total,
    page,
    pageSize,
    stats: {
      incomingCount,
      outgoingCount,
      overdueCount,
      openCount,
    },
    items: rows.map((r) => ({
      ...r,
      isOverdue: isCorrespondenceOverdue(r.dueAt, r.status),
    })),
  };
}

export async function getCorrespondenceDetailQuery(session: AuthSession, id: string) {
  const [row] = await db
    .select({
      letter: correspondences,
      party: parties,
    })
    .from(correspondences)
    .innerJoin(parties, eq(correspondences.partyId, parties.id))
    .where(eq(correspondences.id, id));

  if (!row) return null;

  const refRows = await db
    .select({
      id: referrals.id,
      fromUserId: referrals.fromUserId,
      toUserId: referrals.toUserId,
      note: referrals.note,
      dueAt: referrals.dueAt,
      completedAt: referrals.completedAt,
      completionNote: referrals.completionNote,
      createdAt: referrals.createdAt,
    })
    .from(referrals)
    .where(eq(referrals.correspondenceId, id))
    .orderBy(desc(referrals.createdAt));

  // Enforce confidential visibility
  if (row.letter.confidentiality === "CONFIDENTIAL" && !canViewConfidentialRole(session.roleKeys)) {
    const isCreator = row.letter.createdById === session.user.id;
    const isAssignee = refRows.some((r) => r.toUserId === session.user.id);
    if (!isCreator && !isAssignee) {
      return null;
    }
  }

  const allUsers = await db
    .select({ id: users.id, fullName: users.fullName, username: users.username, isActive: users.isActive })
    .from(users);
  const userMap = new Map(allUsers.map((u) => [u.id, u.fullName]));

  const attachedFiles = await db
    .select()
    .from(files)
    .where(and(eq(files.entityType, "CORRESPONDENCE"), eq(files.entityId, id)))
    .orderBy(files.createdAt);

  let replyTo: { id: string; number: string; subject: string } | null = null;
  if (row.letter.replyToId) {
    const [parent] = await db
      .select({
        id: correspondences.id,
        number: correspondences.number,
        subject: correspondences.subject,
      })
      .from(correspondences)
      .where(eq(correspondences.id, row.letter.replyToId));
    replyTo = parent ?? null;
  }

  const replies = await db
    .select({
      id: correspondences.id,
      number: correspondences.number,
      subject: correspondences.subject,
      status: correspondences.status,
    })
    .from(correspondences)
    .where(eq(correspondences.replyToId, id));

  return {
    letter: {
      ...row.letter,
      isOverdue: isCorrespondenceOverdue(row.letter.dueAt, row.letter.status),
      annotatedByName: row.letter.annotatedById ? (userMap.get(row.letter.annotatedById) ?? "—") : null,
    },
    party: row.party,
    files: attachedFiles,
    referrals: refRows.map((r) => ({
      ...r,
      fromUserName: userMap.get(r.fromUserId) ?? "—",
      toUserName: userMap.get(r.toUserId) ?? "—",
    })),
    replyTo,
    replies,
    activeUsers: allUsers.filter((u) => u.isActive),
  };
}

export async function listPartiesQuery(search?: string) {
  const whereClause = search?.trim()
    ? ilike(parties.nameNormalized, `%${normalizeArabic(search.trim())}%`)
    : undefined;
  return db.select().from(parties).where(whereClause).orderBy(parties.name);
}

export async function listRecentIncomingForReplyQuery() {
  return db
    .select({
      id: correspondences.id,
      number: correspondences.number,
      subject: correspondences.subject,
    })
    .from(correspondences)
    .where(eq(correspondences.direction, "INCOMING"))
    .orderBy(desc(correspondences.registeredAt))
    .limit(50);
}
