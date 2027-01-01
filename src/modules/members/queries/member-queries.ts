import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  approvals,
  documentRequirements,
  familyMembers,
  files,
  guardians,
  members,
  membershipCategories,
  subscriptions,
  users,
} from "@/db/schema";
import type { AuthSession } from "@/lib/auth";
import { normalizeArabic } from "@/lib/arabic";
import { maskNationalId } from "@/lib/egyptian-id";

function todayCairoDateStr(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Computes effective member status (marks ACTIVE as EXPIRED when latest subscription ended).
 */
function computeEffectiveStatus(status: string, latestEndsAt: string | null): string {
  if (status === "ACTIVE" && latestEndsAt && latestEndsAt < todayCairoDateStr()) {
    return "EXPIRED";
  }
  return status;
}

export async function listMembersQuery(
  session: AuthSession,
  params: {
    search?: string;
    status?: string;
    categoryId?: string;
    page?: number;
    pageSize?: number;
  },
) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 15));
  const offset = (page - 1) * pageSize;

  const conditions = [];
  if (params.search?.trim()) {
    const raw = `%${params.search.trim()}%`;
    const norm = `%${normalizeArabic(params.search.trim())}%`;
    conditions.push(
      or(
        ilike(members.fullNameNormalized, norm),
        ilike(members.memberNo, raw),
        ilike(members.applicationNo, raw),
        ilike(members.phone, raw),
      ),
    );
  }
  const today = todayCairoDateStr();
  if (params.status && params.status !== "ALL") {
    if (params.status === "EXPIRED") {
      conditions.push(
        or(
          eq(members.status, "EXPIRED"),
          and(
            eq(members.status, "ACTIVE"),
            sql`(SELECT max(ends_at) FROM subscriptions WHERE subscriptions.member_id = ${members.id}) < ${today}`,
          ),
        ),
      );
    } else if (params.status === "ACTIVE") {
      conditions.push(
        and(
          eq(members.status, "ACTIVE"),
          sql`COALESCE((SELECT max(ends_at) FROM subscriptions WHERE subscriptions.member_id = ${members.id}), ${today}) >= ${today}`,
        ),
      );
    } else {
      conditions.push(eq(members.status, params.status));
    }
  }
  if (params.categoryId && params.categoryId !== "ALL") {
    conditions.push(eq(members.categoryId, params.categoryId));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(members)
    .where(whereClause);

  const rows = await db
    .select({
      id: members.id,
      applicationNo: members.applicationNo,
      memberNo: members.memberNo,
      nationalId: members.nationalId,
      passportNo: members.passportNo,
      fullName: members.fullName,
      phone: members.phone,
      status: members.status,
      applicationDate: members.applicationDate,
      categoryId: members.categoryId,
      categoryName: membershipCategories.nameAr,
      categoryKey: membershipCategories.key,
    })
    .from(members)
    .innerJoin(membershipCategories, eq(members.categoryId, membershipCategories.id))
    .where(whereClause)
    .orderBy(desc(members.createdAt))
    .limit(pageSize)
    .offset(offset);

  const memberIds = rows.map((r) => r.id);
  const latestEndMap = new Map<string, string>();
  if (memberIds.length > 0) {
    const subRows = await db
      .select({
        memberId: subscriptions.memberId,
        maxEnd: sql<string>`max(${subscriptions.endsAt})`,
      })
      .from(subscriptions)
      .where(inArray(subscriptions.memberId, memberIds))
      .groupBy(subscriptions.memberId);

    for (const s of subRows) {
      if (s.maxEnd) latestEndMap.set(s.memberId, s.maxEnd);
    }
  }

  const canSeeSensitive = session.permissions.has("members.sensitive.view");

  // Summary counters with accurate SQL-level EXPIRED calculation
  const allForStats = await db
    .select({
      status: members.status,
      maxEnd: sql<string | null>`(SELECT max(ends_at) FROM subscriptions WHERE subscriptions.member_id = ${members.id})`,
    })
    .from(members);

  let activeCount = 0;
  let pendingCount = 0;
  let awaitingPaymentCount = 0;
  for (const row of allForStats) {
    const eff = computeEffectiveStatus(row.status, row.maxEnd);
    if (eff === "ACTIVE") activeCount += 1;
    else if (eff === "PENDING" || eff === "REVIEWED") pendingCount += 1;
    else if (eff === "APPROVED_AWAITING_PAYMENT") awaitingPaymentCount += 1;
  }

  return {
    total,
    page,
    pageSize,
    stats: {
      totalAll: allForStats.length,
      active: activeCount,
      pending: pendingCount,
      awaitingPayment: awaitingPaymentCount,
    },
    items: rows.map((r) => {
      const latestEndsAt = latestEndMap.get(r.id) ?? null;
      return {
        ...r,
        status: computeEffectiveStatus(r.status, latestEndsAt),
        latestEndsAt,
        nationalIdDisplay: r.nationalId
          ? canSeeSensitive
            ? r.nationalId
            : maskNationalId(r.nationalId)
          : r.passportNo
            ? `جواز: ${r.passportNo}`
            : "—",
      };
    }),
  };
}

export async function getMemberProfileQuery(session: AuthSession, memberId: string) {
  const [row] = await db
    .select({
      member: members,
      category: membershipCategories,
    })
    .from(members)
    .innerJoin(membershipCategories, eq(members.categoryId, membershipCategories.id))
    .where(eq(members.id, memberId));

  if (!row) return null;

  const [guardian] = await db
    .select()
    .from(guardians)
    .where(eq(guardians.memberId, memberId));

  const family = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.memberId, memberId));

  const subs = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.memberId, memberId))
    .orderBy(desc(subscriptions.endsAt));

  const memberFiles = await db
    .select()
    .from(files)
    .where(and(eq(files.entityType, "MEMBER"), eq(files.entityId, memberId)))
    .orderBy(desc(files.createdAt));

  const docReqs = await db
    .select()
    .from(documentRequirements)
    .where(eq(documentRequirements.categoryKey, row.category.key));

  const approvalRows = await db
    .select({
      id: approvals.id,
      step: approvals.step,
      decision: approvals.decision,
      comment: approvals.comment,
      decidedAt: approvals.decidedAt,
      userName: users.fullName,
    })
    .from(approvals)
    .innerJoin(users, eq(approvals.userId, users.id))
    .where(and(eq(approvals.entityType, "MEMBER"), eq(approvals.entityId, memberId)))
    .orderBy(desc(approvals.decidedAt));

  const canSeeSensitive = session.permissions.has("members.sensitive.view");
  const latestEndsAt = subs[0]?.endsAt ?? null;

  return {
    member: {
      ...row.member,
      status: computeEffectiveStatus(row.member.status, latestEndsAt),
      nationalId: row.member.nationalId
        ? canSeeSensitive
          ? row.member.nationalId
          : maskNationalId(row.member.nationalId)
        : null,
    },
    category: row.category,
    guardian: guardian
      ? {
          ...guardian,
          nationalId: canSeeSensitive ? guardian.nationalId : maskNationalId(guardian.nationalId),
        }
      : null,
    familyMembers: family,
    subscriptions: subs,
    files: memberFiles,
    documentRequirements: docReqs,
    approvals: approvalRows,
  };
}

export async function listMembershipSettingsQuery() {
  const categories = await db
    .select()
    .from(membershipCategories)
    .orderBy(membershipCategories.key);
  const requirements = await db
    .select()
    .from(documentRequirements)
    .orderBy(documentRequirements.categoryKey, documentRequirements.documentKind);
  return { categories, requirements };
}
