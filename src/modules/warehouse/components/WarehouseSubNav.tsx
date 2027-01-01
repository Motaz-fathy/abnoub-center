"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/warehouse", label: "الأرصدة ونظرة عامة", exact: true },
  { href: "/warehouse/items", label: "الأصناف" },
  { href: "/warehouse/documents", label: "مستندات المخزن" },
  { href: "/warehouse/custody", label: "العهد" },
  { href: "/warehouse/counts", label: "الجرد المخزني" },
];

export function WarehouseSubNav() {
  const pathname = usePathname();
  return (
    <nav className="no-print flex flex-wrap gap-1.5 border-b pb-2">
      {TABS.map((t) => {
        const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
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
