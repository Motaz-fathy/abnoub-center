"use client";

import { SubNavBar, type SubNavItem } from "@/components/shared/SubNavBar";

const WAREHOUSE_TABS: SubNavItem[] = [
  { href: "/warehouse", label: "الأرصدة ونظرة عامة", exact: true },
  { href: "/warehouse/items", label: "الأصناف" },
  { href: "/warehouse/documents", label: "مستندات المخزن" },
  { href: "/warehouse/custody", label: "العهد" },
  { href: "/warehouse/counts", label: "الجرد المخزني" },
];

export function WarehouseSubNav() {
  return <SubNavBar items={WAREHOUSE_TABS} ariaLabel="أقسام المخازن والعهد" />;
}
