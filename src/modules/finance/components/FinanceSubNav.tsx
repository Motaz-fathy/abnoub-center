"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const FINANCE_TABS = [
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
  const pathname = usePathname();

  return (
    <nav className="no-print flex flex-wrap gap-1.5 border-b pb-2">
      {FINANCE_TABS.map((tab) => {
        const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition",
              active
                ? "bg-primary text-primary-foreground"
                : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
