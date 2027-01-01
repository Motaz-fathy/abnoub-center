"use client";

import { SubNavBar, type SubNavItem } from "@/components/shared/SubNavBar";

const FINANCE_TABS: SubNavItem[] = [
  { href: "/finance", label: "نظرة عامة", exact: true },
  { href: "/finance/receipts", label: "الإيصالات" },
  { href: "/finance/vouchers", label: "أذون الصرف" },
  { href: "/finance/approvals", label: "صندوق الاعتمادات" },
  { href: "/finance/budget", label: "الميزانية والربط" },
  { href: "/finance/activities", label: "خطط الأنشطة" },
  { href: "/finance/accounts", label: "الحسابات والخزينة" },
  { href: "/finance/import", label: "استيراد Excel" },
];

export function FinanceSubNav() {
  return <SubNavBar items={FINANCE_TABS} ariaLabel="أقسام الإدارة المالية" />;
}
