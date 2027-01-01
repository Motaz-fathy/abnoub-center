"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/work", label: "لوحة وقائمة المهام", exact: true },
  { href: "/work/meetings", label: "اجتماعات مجلس الإدارة والقرارات" },
];

export function WorkSubNav() {
  const pathname = usePathname();
  return (
    <nav className="no-print flex flex-wrap gap-1.5 border-b pb-2">
      {TABS.map((t) => {
        const active = t.exact
          ? pathname === t.href || pathname.startsWith("/work/tasks")
          : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition",
              active
                ? "bg-primary text-primary-foreground"
                : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
