export const ROLE_KEYS = [
  "ADMIN",
  "CHAIRMAN",
  "VICE_CHAIRMAN",
  "EXECUTIVE_DIRECTOR",
  "EMPLOYEE",
  "TREASURER",
  "AUDITOR",
  "EMP_MEMBERS",
  "EMP_ARCHIVE",
  "EMP_FINANCE_ENTRY",
  "EMP_STOREKEEPER",
] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];

export interface RoleDefinition {
  key: RoleKey;
  nameAr: string;
  descriptionAr: string;
  category: "BASE" | "DEPARTMENT_SET";
}

export const ROLE_DEFINITIONS: readonly RoleDefinition[] = [
  {
    key: "ADMIN",
    nameAr: "مدير النظام",
    descriptionAr: "إدارة المستخدمين والأدوار والإعدادات التقنية دون أي صلاحية مالية",
    category: "BASE",
  },
  {
    key: "CHAIRMAN",
    nameAr: "رئيس مجلس الإدارة",
    descriptionAr: "الاعتماد النهائي والتفويض ومتابعة كافة الإدارات",
    category: "BASE",
  },
  {
    key: "VICE_CHAIRMAN",
    nameAr: "نائب رئيس مجلس الإدارة",
    descriptionAr: "المتابعة والاعتماد عند وجود تفويض سارٍ من رئيس المجلس",
    category: "BASE",
  },
  {
    key: "EXECUTIVE_DIRECTOR",
    nameAr: "المدير التنفيذي",
    descriptionAr: "إدارة التشغيل ومراجعة واعتماد العضويات والمخازن وإحالة المراسلات",
    category: "BASE",
  },
  {
    key: "EMPLOYEE",
    nameAr: "موظف",
    descriptionAr: "دور أساسي يُدمج مع مجموعات صلاحيات الأقسام",
    category: "BASE",
  },
  {
    key: "TREASURER",
    nameAr: "أمين الصندوق",
    descriptionAr: "مراجعة أذون الصرف وترحيل الإيصالات ومتابعة الخزينة والميزانية",
    category: "BASE",
  },
  {
    key: "AUDITOR",
    nameAr: "مراقب / مراجع",
    descriptionAr: "اطلاع وقراءة فقط على كافة السجلات والتقارير وسجل التدقيق",
    category: "BASE",
  },
  {
    key: "EMP_MEMBERS",
    nameAr: "موظف شؤون العضوية",
    descriptionAr: "تسجيل وتعديل ملفات الأعضاء وطلبات الاشتراك",
    category: "DEPARTMENT_SET",
  },
  {
    key: "EMP_ARCHIVE",
    nameAr: "موظف الأرشيف والسكرتارية",
    descriptionAr: "تسجيل ومتابعة المراسلات الواردة والصادرة",
    category: "DEPARTMENT_SET",
  },
  {
    key: "EMP_FINANCE_ENTRY",
    nameAr: "موظف إدخال مالي",
    descriptionAr: "إعداد مسودات الإيصالات وأذون الصرف",
    category: "DEPARTMENT_SET",
  },
  {
    key: "EMP_STOREKEEPER",
    nameAr: "أمين المخزن",
    descriptionAr: "إعداد وتنفيذ مستندات المخازن والعهد والجرد",
    category: "DEPARTMENT_SET",
  },
];

export interface PermissionDefinition {
  key: string;
  nameAr: string;
  module: string;
}

export const PERMISSION_CATALOG: readonly PermissionDefinition[] = [
  // Users, Roles, Delegations, Settings
  { key: "users.account.view", nameAr: "عرض حسابات المستخدمين", module: "admin" },
  { key: "users.account.manage", nameAr: "إدارة حسابات المستخدمين", module: "admin" },
  { key: "users.account.request", nameAr: "طلب إنشاء أو تعديل حساب", module: "admin" },
  { key: "roles.assignment.view", nameAr: "عرض الأدوار والصلاحيات", module: "admin" },
  { key: "roles.assignment.manage", nameAr: "تعديل الأدوار والصلاحيات", module: "admin" },
  { key: "delegations.approval.view", nameAr: "عرض التفويضات", module: "admin" },
  { key: "delegations.approval.manage", nameAr: "إنشاء وإلغاء تفويضات الاعتماد", module: "admin" },
  { key: "settings.system.view", nameAr: "عرض إعدادات النظام", module: "admin" },
  { key: "settings.system.manage", nameAr: "تعديل إعدادات النظام", module: "admin" },
  { key: "backup.system.manage", nameAr: "إدارة النسخ الاحتياطي", module: "admin" },

  // Members
  { key: "members.member.view", nameAr: "عرض الأعضاء", module: "members" },
  { key: "members.member.create", nameAr: "تسجيل طلب عضوية", module: "members" },
  { key: "members.member.edit", nameAr: "تعديل بيانات الأعضاء", module: "members" },
  { key: "members.member.review", nameAr: "مراجعة طلبات العضوية", module: "members" },
  { key: "members.member.approve", nameAr: "اعتماد أو رفض العضويات", module: "members" },
  { key: "members.sensitive.view", nameAr: "عرض الرقم القومي الكامل", module: "members" },
  { key: "members.settings.manage", nameAr: "إدارة فئات العضوية ومتطلبات المرفقات", module: "members" },

  // Finance
  { key: "finance.receipt.view", nameAr: "عرض الإيصالات", module: "finance" },
  { key: "finance.receipt.create", nameAr: "إنشاء مسودة إيصال", module: "finance" },
  { key: "finance.receipt.post", nameAr: "ترحيل الإيصالات", module: "finance" },
  { key: "finance.receipt.reverse", nameAr: "عكس إيصال مرحّل", module: "finance" },
  { key: "finance.voucher.view", nameAr: "عرض أذون الصرف", module: "finance" },
  { key: "finance.voucher.create", nameAr: "إنشاء مسودة إذن صرف", module: "finance" },
  { key: "finance.voucher.review_treasurer", nameAr: "مراجعة أمين الصندوق لإذن الصرف", module: "finance" },
  { key: "finance.voucher.review_director", nameAr: "مراجعة المدير التنفيذي لإذن الصرف", module: "finance" },
  { key: "finance.voucher.approve_final", nameAr: "الاعتماد النهائي لإذن الصرف", module: "finance" },
  { key: "finance.voucher.pay", nameAr: "صرف إذن معتمد", module: "finance" },
  { key: "finance.budget.view", nameAr: "عرض الميزانية وخطط الأنشطة", module: "finance" },
  { key: "finance.account.view", nameAr: "عرض الخزينة والحسابات", module: "finance" },
  { key: "finance.year.close", nameAr: "إقفال السنة المالية", module: "finance" },

  // Warehouse
  { key: "warehouse.item.view", nameAr: "عرض أصناف المخزن", module: "warehouse" },
  { key: "warehouse.item.manage", nameAr: "إدارة أصناف المخزن", module: "warehouse" },
  { key: "warehouse.document.view", nameAr: "عرض مستندات المخازن", module: "warehouse" },
  { key: "warehouse.document.create", nameAr: "إنشاء مستند مخزني", module: "warehouse" },
  { key: "warehouse.document.approve", nameAr: "اعتماد مستند مخزني", module: "warehouse" },
  { key: "warehouse.document.execute", nameAr: "تنفيذ مستند مخزني", module: "warehouse" },
  { key: "warehouse.custody.view", nameAr: "عرض العهد", module: "warehouse" },
  { key: "warehouse.custody.manage", nameAr: "تسليم واسترداد العهد", module: "warehouse" },
  { key: "warehouse.count.manage", nameAr: "إجراء الجرد المخزني", module: "warehouse" },

  // Archive
  { key: "archive.letter.view", nameAr: "عرض سجل الصادر والوارد", module: "archive" },
  { key: "archive.letter.register", nameAr: "قيد مراسلة جديدة", module: "archive" },
  { key: "archive.letter.annotate", nameAr: "التأشير على المراسلات", module: "archive" },
  { key: "archive.letter.assign", nameAr: "إحالة المراسلات", module: "archive" },
  { key: "archive.letter.follow", nameAr: "متابعة وإغلاق المراسلات", module: "archive" },
  { key: "archive.letter.approve_outgoing", nameAr: "اعتماد الصادر", module: "archive" },

  // Work & Decisions
  { key: "work.meeting.view", nameAr: "عرض اجتماعات مجلس الإدارة", module: "work" },
  { key: "work.meeting.manage", nameAr: "إدارة اجتماعات مجلس الإدارة", module: "work" },
  { key: "work.decision.view", nameAr: "عرض القرارات", module: "work" },
  { key: "work.decision.create", nameAr: "إصدار قرارات", module: "work" },
  { key: "work.task.view", nameAr: "عرض المهام", module: "work" },
  { key: "work.task.create", nameAr: "إنشاء مهام", module: "work" },
  { key: "work.task.assign", nameAr: "توزيع المهام", module: "work" },
  { key: "work.task.follow", nameAr: "متابعة واعتماد المهام", module: "work" },
  { key: "work.task.update_own", nameAr: "تحديث المهام المسندة", module: "work" },

  // Audit Log
  { key: "audit.log.view_all", nameAr: "عرض سجل التدقيق الكامل", module: "audit" },
  { key: "audit.log.view_technical", nameAr: "عرض سجل التدقيق التقني فقط", module: "audit" },
  { key: "audit.log.view_department", nameAr: "عرض سجل تدقيق الإدارات", module: "audit" },
] as const;

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleKey, readonly string[]> = {
  ADMIN: [
    "users.account.view",
    "users.account.manage",
    "roles.assignment.view",
    "roles.assignment.manage",
    "delegations.approval.view",
    "settings.system.view",
    "settings.system.manage",
    "backup.system.manage",
    "audit.log.view_technical",
  ],
  CHAIRMAN: [
    "users.account.view",
    "roles.assignment.view",
    "delegations.approval.view",
    "delegations.approval.manage",
    "settings.system.view",
    "members.member.view",
    "members.sensitive.view",
    "members.member.approve",
    "members.settings.manage",
    "finance.receipt.view",
    "finance.voucher.view",
    "finance.voucher.approve_final",
    "finance.budget.view",
    "finance.account.view",
    "finance.year.close",
    "warehouse.item.view",
    "warehouse.document.view",
    "warehouse.custody.view",
    "archive.letter.view",
    "archive.letter.annotate",
    "archive.letter.approve_outgoing",
    "work.meeting.view",
    "work.meeting.manage",
    "work.decision.view",
    "work.decision.create",
    "work.task.view",
    "work.task.create",
    "work.task.follow",
    "audit.log.view_all",
  ],
  VICE_CHAIRMAN: [
    "users.account.view",
    "roles.assignment.view",
    "delegations.approval.view",
    "settings.system.view",
    "members.member.view",
    "members.sensitive.view",
    "finance.receipt.view",
    "finance.voucher.view",
    "finance.budget.view",
    "finance.account.view",
    "warehouse.item.view",
    "warehouse.document.view",
    "warehouse.custody.view",
    "archive.letter.view",
    "archive.letter.annotate",
    "work.meeting.view",
    "work.decision.view",
    "work.decision.create",
    "work.task.view",
    "work.task.create",
    "work.task.follow",
    "audit.log.view_all",
  ],
  EXECUTIVE_DIRECTOR: [
    "users.account.view",
    "users.account.request",
    "members.member.view",
    "members.member.review",
    "members.member.approve",
    "members.sensitive.view",
    "members.settings.manage",
    "finance.receipt.view",
    "finance.voucher.view",
    "finance.voucher.review_director",
    "finance.budget.view",
    "warehouse.item.view",
    "warehouse.document.view",
    "warehouse.document.approve",
    "warehouse.custody.view",
    "archive.letter.view",
    "archive.letter.annotate",
    "archive.letter.assign",
    "work.meeting.view",
    "work.decision.view",
    "work.task.view",
    "work.task.assign",
    "audit.log.view_department",
  ],
  EMPLOYEE: ["work.task.view", "work.task.update_own"],
  TREASURER: [
    "members.member.view",
    "finance.receipt.view",
    "finance.receipt.post",
    "finance.receipt.reverse",
    "finance.voucher.view",
    "finance.voucher.review_treasurer",
    "finance.voucher.pay",
    "finance.budget.view",
    "finance.account.view",
    "warehouse.item.view",
    "warehouse.document.view",
    "work.task.view",
    "work.task.update_own",
  ],
  AUDITOR: [
    "users.account.view",
    "roles.assignment.view",
    "delegations.approval.view",
    "settings.system.view",
    "members.member.view",
    "members.sensitive.view",
    "finance.receipt.view",
    "finance.voucher.view",
    "finance.budget.view",
    "finance.account.view",
    "warehouse.item.view",
    "warehouse.document.view",
    "warehouse.custody.view",
    "archive.letter.view",
    "work.meeting.view",
    "work.decision.view",
    "work.task.view",
    "audit.log.view_all",
  ],
  EMP_MEMBERS: [
    "members.member.view",
    "members.member.create",
    "members.member.edit",
    "members.sensitive.view",
    "work.task.view",
    "work.task.update_own",
  ],
  EMP_ARCHIVE: [
    "archive.letter.view",
    "archive.letter.register",
    "archive.letter.follow",
    "work.task.view",
    "work.task.update_own",
  ],
  EMP_FINANCE_ENTRY: [
    "finance.receipt.view",
    "finance.receipt.create",
    "finance.voucher.view",
    "finance.voucher.create",
    "finance.budget.view",
    "work.task.view",
    "work.task.update_own",
  ],
  EMP_STOREKEEPER: [
    "warehouse.item.view",
    "warehouse.item.manage",
    "warehouse.document.view",
    "warehouse.document.create",
    "warehouse.document.execute",
    "warehouse.custody.view",
    "warehouse.custody.manage",
    "warehouse.count.manage",
    "work.task.view",
    "work.task.update_own",
  ],
};

export interface DelegationGrant {
  permissionKey: string;
  startsAt: Date;
  endsAt: Date;
  revokedAt: Date | null;
}

/**
 * Pure policy resolver combining role permissions and active delegations
 * while hard-enforcing ADMIN (no finance) and AUDITOR (read-only) invariants.
 */
export function resolveEffectivePermissions(input: {
  roleKeys: string[];
  rolePermissionKeys: string[];
  delegations: DelegationGrant[];
  now?: Date;
}): Set<string> {
  const now = input.now ?? new Date();
  const perms = new Set<string>(input.rolePermissionKeys);

  for (const d of input.delegations) {
    if (d.revokedAt === null && d.startsAt <= now && d.endsAt >= now) {
      perms.add(d.permissionKey);
    }
  }

  // Hard invariant 1: ADMIN is strictly technical — never allowed financial actions or data.
  if (input.roleKeys.includes("ADMIN")) {
    for (const key of Array.from(perms)) {
      if (key.startsWith("finance.")) {
        perms.delete(key);
      }
    }
  }

  // Hard invariant 2: AUDITOR (when not holding other operational roles) is strictly read-only.
  if (input.roleKeys.length > 0 && input.roleKeys.every((r) => r === "AUDITOR")) {
    for (const key of Array.from(perms)) {
      const action = key.split(".")[2] ?? "";
      if (!action.startsWith("view")) {
        perms.delete(key);
      }
    }
  }

  return perms;
}

export function isPermissionAllowedForRole(roleKey: string, permissionKey: string): boolean {
  if (roleKey === "ADMIN" && permissionKey.startsWith("finance.")) {
    return false;
  }
  if (roleKey === "AUDITOR") {
    const action = permissionKey.split(".")[2] ?? "";
    return action.startsWith("view");
  }
  return true;
}

export function assertNotSelfApproval(actorId: string, recordCreatedById: string | null | undefined) {
  if (recordCreatedById && actorId === recordCreatedById) {
    throw new Error("لا يجوز اعتماد سجل قمت بإنشائه بنفسك");
  }
}

export function assertNotSelfRoleChange(actorId: string, targetUserId: string) {
  if (actorId === targetUserId) {
    throw new Error("لا يجوز للمستخدم تعديل أدواره أو صلاحياته الشخصية");
  }
}
