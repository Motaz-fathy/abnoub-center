import { config } from "dotenv";
config({ path: ".env" });

import { hash } from "@node-rs/argon2";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { createPgClient } from "./connection";
import * as schema from "./schema";
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  ROLE_DEFINITIONS,
  type RoleKey,
} from "../lib/permissions";
import { normalizeArabic } from "../lib/arabic";

async function hashPassword(plain: string): Promise<string> {
  return hash(plain, {
    algorithm: 2, // Argon2id
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function main() {
  const url = process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_ADMIN_URL or DATABASE_URL is required");
  }

  const client = createPgClient(url, { max: 1 });
  const db = drizzle(client, { schema });

  try {
    console.log("▶ Seeding roles & permissions...");
    const roleIdByKey = new Map<string, string>();
    for (const def of ROLE_DEFINITIONS) {
      const [existing] = await db
        .select()
        .from(schema.roles)
        .where(eq(schema.roles.key, def.key));
      if (existing) {
        roleIdByKey.set(def.key, existing.id);
      } else {
        const [inserted] = await db
          .insert(schema.roles)
          .values({
            key: def.key,
            nameAr: def.nameAr,
            descriptionAr: def.descriptionAr,
            category: def.category,
            isSystem: true,
          })
          .returning();
        roleIdByKey.set(def.key, inserted.id);
      }
    }

    const permIdByKey = new Map<string, string>();
    for (const perm of PERMISSION_CATALOG) {
      const [existing] = await db
        .select()
        .from(schema.permissions)
        .where(eq(schema.permissions.key, perm.key));
      if (existing) {
        permIdByKey.set(perm.key, existing.id);
      } else {
        const [inserted] = await db
          .insert(schema.permissions)
          .values({
            key: perm.key,
            nameAr: perm.nameAr,
            module: perm.module,
          })
          .returning();
        permIdByKey.set(perm.key, inserted.id);
      }
    }

    for (const [roleKey, permKeys] of Object.entries(DEFAULT_ROLE_PERMISSIONS) as [
      RoleKey,
      readonly string[],
    ][]) {
      const roleId = roleIdByKey.get(roleKey);
      if (!roleId) continue;
      for (const permKey of permKeys) {
        const permId = permIdByKey.get(permKey);
        if (!permId) continue;
        await db
          .insert(schema.rolePermissions)
          .values({ roleId, permissionId: permId })
          .onConflictDoNothing();
      }
    }

    console.log("▶ Seeding initial admin account...");
    const adminInitialPassword = process.env.ADMIN_INITIAL_PASSWORD || "AdminChangeMe2026!";
    const [existingAdmin] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.username, "admin"));

    if (!existingAdmin) {
      const passwordHash = await hashPassword(adminInitialPassword);
      const [adminUser] = await db
        .insert(schema.users)
        .values({
          username: "admin",
          fullName: "مدير النظام",
          passwordHash,
          isActive: true,
          mustChangePassword: true,
        })
        .returning();

      const adminRoleId = roleIdByKey.get("ADMIN")!;
      await db
        .insert(schema.userRoles)
        .values({ userId: adminUser.id, roleId: adminRoleId })
        .onConflictDoNothing();
    }

    console.log("▶ Seeding Fiscal Year 2026/2027 & default settings...");
    await db
      .insert(schema.fiscalYears)
      .values({
        name: "2026/2027",
        startsAt: "2026-07-01",
        endsAt: "2027-06-30",
        status: "OPEN",
      })
      .onConflictDoNothing();

    const defaultSettings: { key: string; value: unknown; descriptionAr: string }[] = [
      {
        key: "center.name",
        value: "مركز التنمية الشبابية لمدينة أبنوب",
        descriptionAr: "الاسم الرسمي للمركز في الترويسات والتقارير",
      },
      {
        key: "archive.numbering_mode",
        value: "CALENDAR_YEAR",
        descriptionAr: "نمط ترقيم سجل الصادر والوارد (السنة الميلادية افتراضياً)",
      },
      {
        key: "auth.idle_timeout_minutes",
        value: 30,
        descriptionAr: "مهلة انتهاء الجلسة عند الخمول بالدقائق",
      },
      {
        key: "members.min_age_years",
        value: 7,
        descriptionAr: "الحد الأدنى لسن العضوية بالسنوات",
      },
      {
        key: "finance.voucher_signatories",
        value: ["CHAIRMAN", "TREASURER"],
        descriptionAr: "الأدوار المطلوب توقيعها على أذون الصرف",
      },
    ];

    for (const s of defaultSettings) {
      await db
        .insert(schema.settings)
        .values({ key: s.key, value: s.value, descriptionAr: s.descriptionAr })
        .onConflictDoNothing();
    }

    console.log("▶ Seeding membership categories & document requirements...");
    const defaultCategories = [
      {
        key: "WORKING",
        nameAr: "عضوية عاملة",
        fee: "300.00",
        durationMonths: 12,
        minAge: 21,
        maxAge: null,
        isActive: true,
      },
      {
        key: "AFFILIATE",
        nameAr: "عضوية منتسبة",
        fee: "150.00",
        durationMonths: 12,
        minAge: 7,
        maxAge: 21,
        isActive: true,
      },
    ];
    for (const cat of defaultCategories) {
      await db.insert(schema.membershipCategories).values(cat).onConflictDoNothing();
    }

    const defaultDocReqs = [
      {
        categoryKey: "WORKING",
        documentKind: "NATIONAL_ID_CARD",
        nameAr: "صورة بطاقة الرقم القومي",
        required: true,
      },
      {
        categoryKey: "WORKING",
        documentKind: "PERSONAL_PHOTO",
        nameAr: "صورة شخصية",
        required: true,
      },
      {
        categoryKey: "AFFILIATE",
        documentKind: "PERSONAL_PHOTO",
        nameAr: "صورة شخصية",
        required: true,
      },
      {
        categoryKey: "AFFILIATE",
        documentKind: "BIRTH_CERTIFICATE",
        nameAr: "صورة شهادة الميلاد",
        required: true,
      },
      {
        categoryKey: "AFFILIATE",
        documentKind: "GUARDIAN_ID_CARD",
        nameAr: "صورة بطاقة ولي الأمر",
        required: false,
      },
    ];
    for (const req of defaultDocReqs) {
      await db.insert(schema.documentRequirements).values(req).onConflictDoNothing();
    }

    console.log("▶ Seeding default archive parties...");
    const defaultParties = [
      { name: "وزارة الشباب والرياضة", type: "MINISTRY", address: "القاهرة" },
      { name: "مديرية الشباب والرياضة بأسيوط", type: "DIRECTORATE", address: "أسيوط" },
      { name: "إدارة شباب أبنوب", type: "DIRECTORATE", address: "أبنوب - أسيوط" },
      { name: "الوحدة المحلية لمركز ومدينة أبنوب", type: "GOVERNMENT", address: "أبنوب - أسيوط" },
    ];
    for (const p of defaultParties) {
      await db
        .insert(schema.parties)
        .values({
          name: p.name,
          nameNormalized: normalizeArabic(p.name),
          type: p.type,
          address: p.address,
          isActive: true,
        })
        .onConflictDoNothing();
    }

    console.log("▶ Seeding Budget 2026/2027, accounts, and Excel category mappings...");
    await db
      .insert(schema.settings)
      .values({
        key: "finance.approval_chain",
        value: ["TREASURER_REVIEWED", "DIRECTOR_REVIEWED", "APPROVED"],
        descriptionAr: "سلسلة اعتماد أذون الصرف القابلة للتهيئة",
      })
      .onConflictDoNothing();

    const [fy2027] = await db
      .select()
      .from(schema.fiscalYears)
      .where(eq(schema.fiscalYears.name, "2026/2027"));

    if (fy2027) {
      const budgetSeed: {
        code: string;
        name: string;
        type: "INCOME" | "DEDUCTION" | "EXPENSE";
        plannedAmount: string;
        sharePercent?: string;
        extraPercent?: string;
      }[] = [
        // 4 Revenue Lines (Total: 1,250,000)
        { code: "REV-01", name: "أماكن مؤجرة", type: "INCOME", plannedAmount: "900000.00" },
        { code: "REV-02", name: "إيراد ملاعب", type: "INCOME", plannedAmount: "240000.00" },
        { code: "REV-03", name: "أكاديمية كرة القدم", type: "INCOME", plannedAmount: "60000.00" },
        { code: "REV-04", name: "إيراد اشتراكات", type: "INCOME", plannedAmount: "50000.00" },

        // 4 First Deductions (Total: 345,000)
        {
          code: "DED-01",
          name: "مستحقات الوزارة (ملعب خماسي)",
          type: "DEDUCTION",
          plannedAmount: "54000.00",
          extraPercent: "10.00",
        },
        { code: "DED-02", name: "رسوم نظافة", type: "DEDUCTION", plannedAmount: "6000.00" },
        {
          code: "DED-03",
          name: "حصة الوزارة من الأماكن المؤجرة",
          type: "DEDUCTION",
          plannedAmount: "225000.00",
          sharePercent: "25.00",
        },
        {
          code: "DED-04",
          name: "صيانة ملاعب (20%)",
          type: "DEDUCTION",
          plannedAmount: "60000.00",
          sharePercent: "20.00",
        },

        // 6 Allocations of Remaining 905,000 (Total: 905,000 = 100%)
        {
          code: "ALL-01",
          name: "نشاط رياضي",
          type: "EXPENSE",
          sharePercent: "40.00",
          plannedAmount: "362000.00",
        },
        {
          code: "ALL-02",
          name: "نشاط اجتماعي وفني وديني وثقافي",
          type: "EXPENSE",
          sharePercent: "15.00",
          plannedAmount: "135750.00",
        },
        {
          code: "ALL-03",
          name: "نشاط كشفي وتطوعي",
          type: "EXPENSE",
          sharePercent: "5.00",
          plannedAmount: "45250.00",
        },
        {
          code: "ALL-04",
          name: "تثقيف سياسي",
          type: "EXPENSE",
          sharePercent: "5.00",
          plannedAmount: "45250.00",
        },
        {
          code: "ALL-05",
          name: "ذوو القدرات والهمم",
          type: "EXPENSE",
          sharePercent: "5.00",
          plannedAmount: "45250.00",
        },
        {
          code: "ALL-06",
          name: "مصروفات إدارية",
          type: "EXPENSE",
          sharePercent: "30.00",
          plannedAmount: "271500.00",
        },
      ];

      const lineIdByCode = new Map<string, string>();
      for (const b of budgetSeed) {
        const [existing] = await db
          .select()
          .from(schema.budgetLines)
          .where(
            and(
              eq(schema.budgetLines.fiscalYearId, fy2027.id),
              eq(schema.budgetLines.code, b.code),
            ),
          );
        if (existing) {
          lineIdByCode.set(b.code, existing.id);
        } else {
          const [inserted] = await db
            .insert(schema.budgetLines)
            .values({
              fiscalYearId: fy2027.id,
              code: b.code,
              name: b.name,
              type: b.type,
              sharePercent: b.sharePercent ?? null,
              extraPercent: b.extraPercent ?? null,
              plannedAmount: b.plannedAmount,
              isActive: true,
            })
            .returning();
          lineIdByCode.set(b.code, inserted.id);
        }
      }

      // Default Accounts
      const defaultAccounts = [
        { name: "الخزينة الرئيسية", type: "CASH", purpose: "التحصيل والصرف النقدي اليومي", openingBalance: "0.00" },
        { name: "الحساب الجاري بالبنك", type: "BANK", purpose: "الإيداعات والشيكات وأوامر الدفع", openingBalance: "0.00" },
      ];
      for (const acc of defaultAccounts) {
        await db.insert(schema.accounts).values(acc).onConflictDoNothing();
      }

      // 14 Revenue categories + 13 Expense categories workbook mapping (§14.6)
      const workbookMappings: { direction: "REVENUE" | "EXPENSE"; categoryName: string; code: string }[] = [
        // Revenue (14 categories -> 4 revenue budget lines)
        { direction: "REVENUE", categoryName: "محلات تجارية", code: "REV-01" },
        { direction: "REVENUE", categoryName: "ضرائب عقارية", code: "REV-01" },
        { direction: "REVENUE", categoryName: "تأمينات", code: "REV-01" },
        { direction: "REVENUE", categoryName: "ق مضافة", code: "REV-01" },
        { direction: "REVENUE", categoryName: "ملعب خماسي", code: "REV-02" },
        { direction: "REVENUE", categoryName: "مدرسة كرة القدم", code: "REV-03" },
        { direction: "REVENUE", categoryName: "مدرسة الكاراتيه", code: "REV-03" },
        { direction: "REVENUE", categoryName: "مدرسة الكيك بوكس", code: "REV-03" },
        { direction: "REVENUE", categoryName: "اشتراكات", code: "REV-04" },
        { direction: "REVENUE", categoryName: "إيرادات متنوعة", code: "REV-04" },
        { direction: "REVENUE", categoryName: "رحلات", code: "REV-04" },
        { direction: "REVENUE", categoryName: "أوامر دفع وإعانات وشيكات", code: "REV-04" },
        { direction: "REVENUE", categoryName: "كراسات شروط", code: "REV-04" },
        { direction: "REVENUE", categoryName: "غرامات ومخالفات", code: "REV-04" },

        // Expense (13 categories -> deductions & allocations)
        { direction: "EXPENSE", categoryName: "مستحقات الوزارة", code: "DED-01" },
        { direction: "EXPENSE", categoryName: "حصة الوزارة من الأماكن المؤجرة", code: "DED-03" },
        { direction: "EXPENSE", categoryName: "نسبة الملاعب", code: "DED-04" },
        { direction: "EXPENSE", categoryName: "صيانة وإصلاح", code: "DED-04" },
        { direction: "EXPENSE", categoryName: "نسب مدارس الكاراتيه والكرة والكيك بوكس", code: "ALL-01" },
        { direction: "EXPENSE", categoryName: "الأنشطة", code: "ALL-02" },
        { direction: "EXPENSE", categoryName: "الأصول", code: "ALL-06" },
        { direction: "EXPENSE", categoryName: "ضرائب عقارية", code: "ALL-06" },
        { direction: "EXPENSE", categoryName: "تأمينات", code: "ALL-06" },
        { direction: "EXPENSE", categoryName: "ق مضافة", code: "ALL-06" },
        { direction: "EXPENSE", categoryName: "مصروفات متنوعة", code: "ALL-06" },
        { direction: "EXPENSE", categoryName: "م إدارية", code: "ALL-06" },
        { direction: "EXPENSE", categoryName: "م بنكية", code: "ALL-06" },
      ];

      for (const m of workbookMappings) {
        const lineId = lineIdByCode.get(m.code);
        if (!lineId) continue;
        await db
          .insert(schema.workbookCategoryMappings)
          .values({
            direction: m.direction,
            categoryName: m.categoryName,
            budgetLineId: lineId,
          })
          .onConflictDoNothing();
      }
    }

    console.log("▶ Seeding default warehouse & starter items...");
    await db
      .insert(schema.warehouses)
      .values({
        name: "المخزن الرئيسي",
        location: "مقر مركز التنمية الشبابية بأبنوب",
        isActive: true,
      })
      .onConflictDoNothing();

    const starterItems = [
      { code: "ITM-001", name: "كرة قدم مقاس 5", unit: "كرة", type: "CONSUMABLE", reorderLevel: 5 },
      { code: "ITM-002", name: "كشاف إضاءة ملعب LED", unit: "قطعة", type: "ASSET", reorderLevel: 2 },
      { code: "ITM-003", name: "ورق تصوير A4", unit: "رزمة", type: "CONSUMABLE", reorderLevel: 10 },
      { code: "ITM-004", name: "جهاز حاسب آلي مكتبي", unit: "جهاز", type: "ASSET", reorderLevel: 1 },
    ];
    for (const item of starterItems) {
      await db
        .insert(schema.items)
        .values({
          ...item,
          nameNormalized: normalizeArabic(item.name),
          isActive: true,
        })
        .onConflictDoNothing();
    }

    if (process.env.SEED_DEMO === "true") {
      console.log("▶ SEED_DEMO=true — seeding synthetic demo accounts...");
      const demoUsers: { username: string; fullName: string; roles: RoleKey[] }[] = [
        { username: "chairman", fullName: "رئيس مجلس الإدارة (تجريبي)", roles: ["CHAIRMAN"] },
        { username: "vice_chairman", fullName: "نائب رئيس المجلس (تجريبي)", roles: ["VICE_CHAIRMAN"] },
        { username: "exec_dir", fullName: "المدير التنفيذي (تجريبي)", roles: ["EXECUTIVE_DIRECTOR"] },
        { username: "treasurer", fullName: "أمين الصندوق (تجريبي)", roles: ["TREASURER"] },
        { username: "auditor", fullName: "المراجع المالي والإداري (تجريبي)", roles: ["AUDITOR"] },
        { username: "emp_members", fullName: "موظف العضوية (تجريبي)", roles: ["EMPLOYEE", "EMP_MEMBERS"] },
        { username: "emp_archive", fullName: "موظف الأرشيف (تجريبي)", roles: ["EMPLOYEE", "EMP_ARCHIVE"] },
        { username: "emp_finance", fullName: "موظف الإدخال المالي (تجريبي)", roles: ["EMPLOYEE", "EMP_FINANCE_ENTRY"] },
        { username: "emp_store", fullName: "أمين المخزن (تجريبي)", roles: ["EMPLOYEE", "EMP_STOREKEEPER"] },
      ];

      const demoPassHash = await hashPassword("DemoPass2026!");
      for (const du of demoUsers) {
        let [user] = await db
          .select()
          .from(schema.users)
          .where(eq(schema.users.username, du.username));

        if (!user) {
          [user] = await db
            .insert(schema.users)
            .values({
              username: du.username,
              fullName: du.fullName,
              passwordHash: demoPassHash,
              isActive: true,
              mustChangePassword: false,
            })
            .returning();
        }

        for (const rKey of du.roles) {
          const rId = roleIdByKey.get(rKey);
          if (!rId) continue;
          const [hasRole] = await db
            .select()
            .from(schema.userRoles)
            .where(and(eq(schema.userRoles.userId, user.id), eq(schema.userRoles.roleId, rId)));
          if (!hasRole) {
            await db.insert(schema.userRoles).values({ userId: user.id, roleId: rId });
          }
        }
      }
    }

    console.log("✅ Seed completed successfully");
  } finally {
    await client.end();
  }
}

const isDirectRun = process.argv[1]?.endsWith("seed.ts") || process.argv[1]?.endsWith("seed.mjs");
if (isDirectRun) {
  main().catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  });
}
