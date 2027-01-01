import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  date,
  numeric,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const baseColumns = {
  id: uuid("id").defaultRandom().primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  createdById: uuid("created_by_id"),
};

export const users = pgTable(
  "users",
  {
    ...baseColumns,
    username: text("username").notNull(),
    fullName: text("full_name").notNull(),
    passwordHash: text("password_hash").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    deactivationReason: text("deactivation_reason"),
    failedAttempts: integer("failed_attempts").default(0).notNull(),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    mustChangePassword: boolean("must_change_password").default(true).notNull(),
    version: integer("version").default(1).notNull(),
  },
  (t) => [uniqueIndex("users_username_uidx").on(t.username)],
);

export const roles = pgTable(
  "roles",
  {
    ...baseColumns,
    key: text("key").notNull(),
    nameAr: text("name_ar").notNull(),
    descriptionAr: text("description_ar"),
    category: text("category").notNull().default("BASE"), // 'BASE' | 'DEPARTMENT_SET'
    isSystem: boolean("is_system").default(true).notNull(),
  },
  (t) => [uniqueIndex("roles_key_uidx").on(t.key)],
);

export const permissions = pgTable(
  "permissions",
  {
    ...baseColumns,
    key: text("key").notNull(),
    nameAr: text("name_ar").notNull(),
    module: text("module").notNull(),
  },
  (t) => [uniqueIndex("permissions_key_uidx").on(t.key)],
);

export const userRoles = pgTable(
  "user_roles",
  {
    ...baseColumns,
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("user_roles_user_role_uidx").on(t.userId, t.roleId)],
);

export const rolePermissions = pgTable(
  "role_permissions",
  {
    ...baseColumns,
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("role_permissions_role_perm_uidx").on(t.roleId, t.permissionId)],
);

export const sessions = pgTable(
  "sessions",
  {
    ...baseColumns,
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).defaultNow().notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [
    uniqueIndex("sessions_token_hash_uidx").on(t.tokenHash),
    index("sessions_user_id_idx").on(t.userId),
  ],
);

export const delegations = pgTable(
  "delegations",
  {
    ...baseColumns,
    fromUserId: uuid("from_user_id")
      .notNull()
      .references(() => users.id),
    toUserId: uuid("to_user_id")
      .notNull()
      .references(() => users.id),
    permissionKey: text("permission_key").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    reason: text("reason").notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedById: uuid("revoked_by_id").references(() => users.id),
  },
  (t) => [index("delegations_to_user_idx").on(t.toUserId, t.startsAt, t.endsAt)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    scope: text("scope").notNull().default("TECHNICAL"), // TECHNICAL | MEMBERS | FINANCE | WAREHOUSE | ARCHIVE | WORK
    before: jsonb("before"),
    after: jsonb("after"),
    ip: text("ip"),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("audit_logs_at_idx").on(t.at),
    index("audit_logs_scope_idx").on(t.scope),
    index("audit_logs_user_id_idx").on(t.userId),
    index("audit_logs_entity_idx").on(t.entityType, t.entityId),
  ],
);

export const numberCounters = pgTable(
  "number_counters",
  {
    ...baseColumns,
    key: text("key").notNull(),
    year: integer("year").notNull(),
    value: integer("value").default(0).notNull(),
  },
  (t) => [uniqueIndex("number_counters_key_year_uidx").on(t.key, t.year)],
);

export const settings = pgTable(
  "settings",
  {
    ...baseColumns,
    key: text("key").notNull(),
    value: jsonb("value").notNull(),
    descriptionAr: text("description_ar"),
  },
  (t) => [uniqueIndex("settings_key_uidx").on(t.key)],
);

export const fiscalYears = pgTable(
  "fiscal_years",
  {
    ...baseColumns,
    name: text("name").notNull(),
    startsAt: date("starts_at").notNull(),
    endsAt: date("ends_at").notNull(),
    status: text("status").default("OPEN").notNull(), // 'OPEN' | 'CLOSED'
  },
  (t) => [uniqueIndex("fiscal_years_name_uidx").on(t.name)],
);

// ============================================================================
// Phase 2A — Members & Subscriptions
// ============================================================================

export const membershipCategories = pgTable(
  "membership_categories",
  {
    ...baseColumns,
    key: text("key").notNull(), // 'WORKING' | 'AFFILIATE'
    nameAr: text("name_ar").notNull(),
    fee: numeric("fee", { precision: 14, scale: 2 }).notNull(),
    durationMonths: integer("duration_months").default(12).notNull(),
    minAge: integer("min_age").default(7).notNull(),
    maxAge: integer("max_age"),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (t) => [uniqueIndex("membership_categories_key_uidx").on(t.key)],
);

export const documentRequirements = pgTable(
  "document_requirements",
  {
    ...baseColumns,
    categoryKey: text("category_key").notNull(), // 'WORKING' | 'AFFILIATE'
    documentKind: text("document_kind").notNull(), // NATIONAL_ID_CARD | PERSONAL_PHOTO | BIRTH_CERTIFICATE | GUARDIAN_ID_CARD
    nameAr: text("name_ar").notNull(),
    required: boolean("required").default(true).notNull(),
  },
  (t) => [
    uniqueIndex("document_requirements_cat_kind_uidx").on(t.categoryKey, t.documentKind),
  ],
);

export const files = pgTable(
  "files",
  {
    ...baseColumns,
    originalName: text("original_name").notNull(),
    storageKey: text("storage_key").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    sha256: text("sha256").notNull(),
    entityType: text("entity_type").notNull(), // 'MEMBER' | 'CORRESPONDENCE' | ...
    entityId: uuid("entity_id").notNull(),
    documentKind: text("document_kind"),
  },
  (t) => [
    uniqueIndex("files_storage_key_uidx").on(t.storageKey),
    index("files_entity_idx").on(t.entityType, t.entityId),
  ],
);

export const members = pgTable(
  "members",
  {
    ...baseColumns,
    applicationNo: text("application_no").notNull(),
    memberNo: text("member_no"),
    nationalId: text("national_id"),
    passportNo: text("passport_no"),
    fullName: text("full_name").notNull(),
    fullNameNormalized: text("full_name_normalized").notNull(),
    birthDate: date("birth_date").notNull(),
    gender: text("gender").notNull(), // 'MALE' | 'FEMALE'
    job: text("job"),
    address: text("address").notNull(),
    workplace: text("workplace"),
    syndicateMembership: text("syndicate_membership"),
    otherClubMembership: text("other_club_membership"),
    phone: text("phone").notNull(),
    homePhone: text("home_phone"),
    workPhone: text("work_phone"),
    district: text("district"),
    governorate: text("governorate").default("أسيوط"),
    supportedActivities: jsonb("supported_activities").$type<string[]>().default([]).notNull(),
    favoriteHobby: text("favorite_hobby"),
    favoriteGame: text("favorite_game"),
    formerWorkingMemberNo: text("former_working_member_no"),
    declarationAccepted: boolean("declaration_accepted").default(false).notNull(),
    applicationDate: date("application_date").notNull(),
    photoFileId: uuid("photo_file_id").references(() => files.id),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => membershipCategories.id),
    // PENDING | REVIEWED | APPROVED_AWAITING_PAYMENT | ACTIVE | EXPIRED | SUSPENDED | REJECTED
    status: text("status").default("PENDING").notNull(),
    statusReason: text("status_reason"),
    version: integer("version").default(1).notNull(),
  },
  (t) => [
    uniqueIndex("members_application_no_uidx").on(t.applicationNo),
    uniqueIndex("members_member_no_uidx").on(t.memberNo),
    uniqueIndex("members_national_id_uidx").on(t.nationalId),
    uniqueIndex("members_passport_no_uidx").on(t.passportNo),
    index("members_status_idx").on(t.status),
    index("members_name_norm_idx").on(t.fullNameNormalized),
  ],
);

export const guardians = pgTable(
  "guardians",
  {
    ...baseColumns,
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    nationalId: text("national_id").notNull(),
    phone: text("phone").notNull(),
    consentAt: timestamp("consent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("guardians_member_id_uidx").on(t.memberId)],
);

export const familyMembers = pgTable(
  "family_members",
  {
    ...baseColumns,
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    birthDate: date("birth_date").notNull(),
    relation: text("relation").notNull(),
  },
  (t) => [index("family_members_member_id_idx").on(t.memberId)],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    ...baseColumns,
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => membershipCategories.id),
    startsAt: date("starts_at").notNull(),
    endsAt: date("ends_at").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    paperReceiptNo: text("paper_receipt_no"),
    receiptId: uuid("receipt_id"),
    status: text("status").default("ACTIVE").notNull(), // ACTIVE | EXPIRED | CANCELLED
  },
  (t) => [
    index("subscriptions_member_id_idx").on(t.memberId),
    index("subscriptions_ends_at_idx").on(t.endsAt),
  ],
);

export const approvals = pgTable(
  "approvals",
  {
    ...baseColumns,
    entityType: text("entity_type").notNull(), // 'MEMBER' | 'VOUCHER' | 'STOCK_DOC'
    entityId: uuid("entity_id").notNull(),
    step: text("step").notNull(), // 'DIRECTOR_REVIEW' | 'CHAIRMAN_APPROVAL'
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    decision: text("decision").notNull(), // 'APPROVED' | 'REJECTED' | 'RETURNED'
    comment: text("comment"),
    decidedAt: timestamp("decided_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("approvals_entity_idx").on(t.entityType, t.entityId)],
);

// ============================================================================
// Phase 2B — Archive (Incoming & Outgoing Correspondence)
// ============================================================================

export const parties = pgTable(
  "parties",
  {
    ...baseColumns,
    name: text("name").notNull(),
    nameNormalized: text("name_normalized").notNull(),
    // MINISTRY | DIRECTORATE | GOVERNMENT | CLUB_CENTER | SUPPLIER | INDIVIDUAL | OTHER
    type: text("type").default("GOVERNMENT").notNull(),
    phone: text("phone"),
    address: text("address"),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (t) => [
    uniqueIndex("parties_name_uidx").on(t.name),
    index("parties_name_norm_idx").on(t.nameNormalized),
  ],
);

export const correspondences = pgTable(
  "correspondences",
  {
    ...baseColumns,
    number: text("number").notNull(),
    direction: text("direction").notNull(), // 'INCOMING' | 'OUTGOING'
    externalRef: text("external_ref"),
    partyId: uuid("party_id")
      .notNull()
      .references(() => parties.id),
    subject: text("subject").notNull(),
    subjectNormalized: text("subject_normalized").notNull(),
    summary: text("summary"),
    docDate: date("doc_date").notNull(),
    registeredAt: timestamp("registered_at", { withTimezone: true }).defaultNow().notNull(),
    priority: text("priority").default("NORMAL").notNull(), // 'NORMAL' | 'URGENT' | 'IMMEDIATE'
    confidentiality: text("confidentiality").default("NORMAL").notNull(), // 'NORMAL' | 'CONFIDENTIAL'
    dueAt: date("due_at"),
    // INCOMING: REGISTERED | ANNOTATED | REFERRED | IN_PROGRESS | CLOSED | CANCELLED
    // OUTGOING: DRAFT | APPROVED | SENT | CANCELLED
    status: text("status").notNull(),
    statusReason: text("status_reason"),
    replyToId: uuid("reply_to_id"),
    annotation: text("annotation"),
    annotatedById: uuid("annotated_by_id").references(() => users.id),
    annotatedAt: timestamp("annotated_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    sentMethod: text("sent_method"),
    version: integer("version").default(1).notNull(),
  },
  (t) => [
    uniqueIndex("correspondences_number_uidx").on(t.number),
    index("correspondences_direction_status_idx").on(t.direction, t.status),
    index("correspondences_subject_norm_idx").on(t.subjectNormalized),
    index("correspondences_due_at_idx").on(t.dueAt),
  ],
);

export const referrals = pgTable(
  "referrals",
  {
    ...baseColumns,
    correspondenceId: uuid("correspondence_id")
      .notNull()
      .references(() => correspondences.id, { onDelete: "cascade" }),
    fromUserId: uuid("from_user_id")
      .notNull()
      .references(() => users.id),
    toUserId: uuid("to_user_id")
      .notNull()
      .references(() => users.id),
    note: text("note").notNull(),
    dueAt: date("due_at"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    completionNote: text("completion_note"),
  },
  (t) => [
    index("referrals_correspondence_idx").on(t.correspondenceId),
    index("referrals_to_user_idx").on(t.toUserId),
  ],
);

// ============================================================================
// Phase 3 — Finance, Budget 2026/2027, Activity Plans & Excel Mapping
// ============================================================================

export const budgetLines = pgTable(
  "budget_lines",
  {
    ...baseColumns,
    fiscalYearId: uuid("fiscal_year_id")
      .notNull()
      .references(() => fiscalYears.id),
    code: text("code").notNull(),
    name: text("name").notNull(),
    // INCOME | DEDUCTION | EXPENSE
    type: text("type").notNull(),
    sharePercent: numeric("share_percent", { precision: 5, scale: 2 }),
    extraPercent: numeric("extra_percent", { precision: 5, scale: 2 }),
    plannedAmount: numeric("planned_amount", { precision: 14, scale: 2 }).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (t) => [
    uniqueIndex("budget_lines_fy_code_uidx").on(t.fiscalYearId, t.code),
    index("budget_lines_fy_type_idx").on(t.fiscalYearId, t.type),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    ...baseColumns,
    name: text("name").notNull(),
    type: text("type").notNull(), // 'CASH' | 'BANK'
    purpose: text("purpose"),
    openingBalance: numeric("opening_balance", { precision: 14, scale: 2 }).default("0.00").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (t) => [uniqueIndex("accounts_name_uidx").on(t.name)],
);

export const activities = pgTable(
  "activities",
  {
    ...baseColumns,
    fiscalYearId: uuid("fiscal_year_id")
      .notNull()
      .references(() => fiscalYears.id),
    budgetLineId: uuid("budget_line_id")
      .notNull()
      .references(() => budgetLines.id),
    name: text("name").notNull(),
    // VANGUARDS (طلائع) | YOUTH (شباب) | FAMILY (أسرية) | ALL (جميع المراحل)
    ageGroup: text("age_group").default("ALL").notNull(),
    beneficiariesMale: integer("beneficiaries_male").default(0).notNull(),
    beneficiariesFemale: integer("beneficiaries_female").default(0).notNull(),
    location: text("location").default("مقر المركز").notNull(),
    plannedAmount: numeric("planned_amount", { precision: 14, scale: 2 }).notNull(),
    plannedMonth: integer("planned_month").notNull(), // 1..12
    // PLANNED | IN_PROGRESS | COMPLETED | CANCELLED
    status: text("status").default("PLANNED").notNull(),
  },
  (t) => [index("activities_fy_line_idx").on(t.fiscalYearId, t.budgetLineId)],
);

export const receipts = pgTable(
  "receipts",
  {
    ...baseColumns,
    fiscalYearId: uuid("fiscal_year_id")
      .notNull()
      .references(() => fiscalYears.id),
    number: text("number").notNull(),
    date: date("date").notNull(),
    payerName: text("payer_name").notNull(),
    memberId: uuid("member_id").references(() => members.id),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    amountInWords: text("amount_in_words").notNull(),
    purpose: text("purpose").notNull(),
    budgetLineId: uuid("budget_line_id")
      .notNull()
      .references(() => budgetLines.id),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    workbookCategory: text("workbook_category"),
    method: text("method").default("CASH").notNull(), // CASH | BANK_TRANSFER | CHECK
    paperSerialNo: text("paper_serial_no"),
    receiverName: text("receiver_name").notNull(),
    // DRAFT | POSTED | REVERSED | CANCELLED
    status: text("status").default("DRAFT").notNull(),
    statusReason: text("status_reason"),
    reversedFromId: uuid("reversed_from_id"),
    postedById: uuid("posted_by_id").references(() => users.id),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    version: integer("version").default(1).notNull(),
  },
  (t) => [
    uniqueIndex("receipts_number_uidx").on(t.number),
    uniqueIndex("receipts_paper_serial_uidx").on(t.paperSerialNo),
    index("receipts_fy_status_idx").on(t.fiscalYearId, t.status),
    index("receipts_account_idx").on(t.accountId),
  ],
);

export const paymentVouchers = pgTable(
  "payment_vouchers",
  {
    ...baseColumns,
    fiscalYearId: uuid("fiscal_year_id")
      .notNull()
      .references(() => fiscalYears.id),
    number: text("number").notNull(),
    date: date("date").notNull(),
    payee: text("payee").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    amountInWords: text("amount_in_words").notNull(),
    budgetLineId: uuid("budget_line_id")
      .notNull()
      .references(() => budgetLines.id),
    activityId: uuid("activity_id").references(() => activities.id),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    workbookCategory: text("workbook_category"),
    description: text("description").notNull(),
    method: text("method").default("CASH").notNull(), // CASH | BANK_TRANSFER | CHECK
    // DRAFT | SUBMITTED | TREASURER_REVIEWED | DIRECTOR_REVIEWED | APPROVED | PAID | REVERSED | CANCELLED
    status: text("status").default("DRAFT").notNull(),
    statusReason: text("status_reason"),
    overrunApproved: boolean("overrun_approved").default(false).notNull(),
    reversedFromId: uuid("reversed_from_id"),
    paidById: uuid("paid_by_id").references(() => users.id),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    version: integer("version").default(1).notNull(),
  },
  (t) => [
    uniqueIndex("payment_vouchers_number_uidx").on(t.number),
    index("payment_vouchers_fy_status_idx").on(t.fiscalYearId, t.status),
    index("payment_vouchers_budget_line_idx").on(t.budgetLineId),
    index("payment_vouchers_account_idx").on(t.accountId),
  ],
);

export const workbookCategoryMappings = pgTable(
  "workbook_category_mappings",
  {
    ...baseColumns,
    direction: text("direction").notNull(), // 'REVENUE' | 'EXPENSE'
    categoryName: text("category_name").notNull(),
    budgetLineId: uuid("budget_line_id")
      .notNull()
      .references(() => budgetLines.id),
  },
  (t) => [
    uniqueIndex("workbook_cat_map_dir_name_uidx").on(t.direction, t.categoryName),
  ],
);

// ============================================================================
// Phase 4A — Warehouse, Balances (CHECK >= 0), Custody & Stock Counts
// ============================================================================

export const warehouses = pgTable(
  "warehouses",
  {
    ...baseColumns,
    name: text("name").notNull(),
    location: text("location"),
    keeperId: uuid("keeper_id").references(() => users.id),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (t) => [uniqueIndex("warehouses_name_uidx").on(t.name)],
);

export const items = pgTable(
  "items",
  {
    ...baseColumns,
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameNormalized: text("name_normalized").notNull(),
    unit: text("unit").default("قطعة").notNull(),
    type: text("type").default("CONSUMABLE").notNull(), // 'CONSUMABLE' | 'ASSET'
    reorderLevel: integer("reorder_level").default(5).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (t) => [
    uniqueIndex("items_code_uidx").on(t.code),
    index("items_name_norm_idx").on(t.nameNormalized),
  ],
);

export const stockBalances = pgTable(
  "stock_balances",
  {
    ...baseColumns,
    warehouseId: uuid("warehouse_id")
      .notNull()
      .references(() => warehouses.id),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    quantity: integer("quantity").default(0).notNull(),
  },
  (t) => [
    uniqueIndex("stock_balances_wh_item_uidx").on(t.warehouseId, t.itemId),
    check("stock_balances_qty_non_negative", sql`${t.quantity} >= 0`),
  ],
);

export const stockDocuments = pgTable(
  "stock_documents",
  {
    ...baseColumns,
    number: text("number").notNull(),
    type: text("type").notNull(), // 'IN' | 'OUT' | 'RETURN' | 'ADJUST'
    warehouseId: uuid("warehouse_id")
      .notNull()
      .references(() => warehouses.id),
    recipient: text("recipient"),
    notes: text("notes"),
    status: text("status").default("DRAFT").notNull(), // 'DRAFT' | 'APPROVED' | 'EXECUTED' | 'CANCELLED'
    statusReason: text("status_reason"),
    approvedById: uuid("approved_by_id").references(() => users.id),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    executedById: uuid("executed_by_id").references(() => users.id),
    executedAt: timestamp("executed_at", { withTimezone: true }),
    version: integer("version").default(1).notNull(),
  },
  (t) => [
    uniqueIndex("stock_documents_number_uidx").on(t.number),
    index("stock_documents_wh_status_idx").on(t.warehouseId, t.status),
  ],
);

export const stockLines = pgTable(
  "stock_lines",
  {
    ...baseColumns,
    documentId: uuid("document_id")
      .notNull()
      .references(() => stockDocuments.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    quantity: integer("quantity").notNull(),
    unitCost: numeric("unit_cost", { precision: 14, scale: 2 }).default("0.00").notNull(),
  },
  (t) => [index("stock_lines_doc_idx").on(t.documentId)],
);

export const custodies = pgTable(
  "custodies",
  {
    ...baseColumns,
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    warehouseId: uuid("warehouse_id")
      .notNull()
      .references(() => warehouses.id),
    holderId: uuid("holder_id")
      .notNull()
      .references(() => users.id),
    quantity: integer("quantity").default(1).notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }).defaultNow().notNull(),
    returnedAt: timestamp("returned_at", { withTimezone: true }),
    returnCondition: text("return_condition"),
    notes: text("notes"),
  },
  (t) => [index("custodies_holder_idx").on(t.holderId)],
);

export const stockCounts = pgTable(
  "stock_counts",
  {
    ...baseColumns,
    warehouseId: uuid("warehouse_id")
      .notNull()
      .references(() => warehouses.id),
    date: date("date").notNull(),
    status: text("status").default("OPEN").notNull(), // 'OPEN' | 'FINALIZED'
    notes: text("notes"),
    finalizedById: uuid("finalized_by_id").references(() => users.id),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
  },
  (t) => [index("stock_counts_wh_idx").on(t.warehouseId)],
);

export const stockCountLines = pgTable(
  "stock_count_lines",
  {
    ...baseColumns,
    stockCountId: uuid("stock_count_id")
      .notNull()
      .references(() => stockCounts.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    systemQuantity: integer("system_quantity").notNull(),
    countedQuantity: integer("counted_quantity").notNull(),
  },
  (t) => [
    uniqueIndex("stock_count_lines_count_item_uidx").on(t.stockCountId, t.itemId),
  ],
);

// ============================================================================
// Phase 4B — Work Management (Board Meetings, Decisions, Tasks, Comments, Notifications)
// ============================================================================

export const boardMeetings = pgTable(
  "board_meetings",
  {
    ...baseColumns,
    number: text("number").notNull(),
    date: date("date").notNull(),
    title: text("title").notNull(),
    agenda: text("agenda").notNull(),
    minutesFileId: uuid("minutes_file_id").references(() => files.id),
    status: text("status").default("SCHEDULED").notNull(), // 'SCHEDULED' | 'HELD' | 'CLOSED'
  },
  (t) => [uniqueIndex("board_meetings_number_uidx").on(t.number)],
);

export const decisions = pgTable(
  "decisions",
  {
    ...baseColumns,
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => boardMeetings.id, { onDelete: "cascade" }),
    number: text("number").notNull(),
    text: text("text").notNull(),
    status: text("status").default("OPEN").notNull(), // 'OPEN' | 'IN_PROGRESS' | 'IMPLEMENTED' | 'CANCELLED'
  },
  (t) => [
    uniqueIndex("decisions_number_uidx").on(t.number),
    index("decisions_meeting_idx").on(t.meetingId),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    ...baseColumns,
    title: text("title").notNull(),
    description: text("description"),
    decisionId: uuid("decision_id").references(() => decisions.id),
    assigneeId: uuid("assignee_id")
      .notNull()
      .references(() => users.id),
    dueAt: date("due_at"),
    priority: text("priority").default("NORMAL").notNull(), // 'NORMAL' | 'URGENT' | 'IMMEDIATE'
    status: text("status").default("NEW").notNull(), // 'NEW' | 'IN_PROGRESS' | 'DONE' | 'VERIFIED'
    returnComment: text("return_comment"),
    verifiedById: uuid("verified_by_id").references(() => users.id),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    version: integer("version").default(1).notNull(),
  },
  (t) => [
    index("tasks_assignee_status_idx").on(t.assigneeId, t.status),
    index("tasks_decision_idx").on(t.decisionId),
  ],
);

export const comments = pgTable(
  "comments",
  {
    ...baseColumns,
    entityType: text("entity_type").notNull(), // 'TASK' | 'DECISION'
    entityId: uuid("entity_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    text: text("text").notNull(),
  },
  (t) => [index("comments_entity_idx").on(t.entityType, t.entityId)],
);

export const notifications = pgTable(
  "notifications",
  {
    ...baseColumns,
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    text: text("text").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (t) => [index("notifications_user_read_idx").on(t.userId, t.readAt)],
);

export type UserRow = typeof users.$inferSelect;
export type RoleRow = typeof roles.$inferSelect;
export type PermissionRow = typeof permissions.$inferSelect;
export type DelegationRow = typeof delegations.$inferSelect;
export type AuditLogRow = typeof auditLogs.$inferSelect;
export type SettingRow = typeof settings.$inferSelect;
export type FiscalYearRow = typeof fiscalYears.$inferSelect;
export type MembershipCategoryRow = typeof membershipCategories.$inferSelect;
export type DocumentRequirementRow = typeof documentRequirements.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type MemberRow = typeof members.$inferSelect;
export type GuardianRow = typeof guardians.$inferSelect;
export type FamilyMemberRow = typeof familyMembers.$inferSelect;
export type SubscriptionRow = typeof subscriptions.$inferSelect;
export type ApprovalRow = typeof approvals.$inferSelect;
export type PartyRow = typeof parties.$inferSelect;
export type CorrespondenceRow = typeof correspondences.$inferSelect;
export type ReferralRow = typeof referrals.$inferSelect;
export type BudgetLineRow = typeof budgetLines.$inferSelect;
export type AccountRow = typeof accounts.$inferSelect;
export type ActivityRow = typeof activities.$inferSelect;
export type ReceiptRow = typeof receipts.$inferSelect;
export type PaymentVoucherRow = typeof paymentVouchers.$inferSelect;
export type WorkbookCategoryMappingRow = typeof workbookCategoryMappings.$inferSelect;
export type WarehouseRow = typeof warehouses.$inferSelect;
export type ItemRow = typeof items.$inferSelect;
export type StockBalanceRow = typeof stockBalances.$inferSelect;
export type StockDocumentRow = typeof stockDocuments.$inferSelect;
export type StockLineRow = typeof stockLines.$inferSelect;
export type CustodyRow = typeof custodies.$inferSelect;
export type StockCountRow = typeof stockCounts.$inferSelect;
export type StockCountLineRow = typeof stockCountLines.$inferSelect;
export type BoardMeetingRow = typeof boardMeetings.$inferSelect;
export type DecisionRow = typeof decisions.$inferSelect;
export type TaskRow = typeof tasks.$inferSelect;
export type CommentRow = typeof comments.$inferSelect;
export type NotificationRow = typeof notifications.$inferSelect;
