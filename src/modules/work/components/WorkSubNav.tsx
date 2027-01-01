"use client";

import { SubNavBar, type SubNavItem } from "@/components/shared/SubNavBar";

const WORK_TABS: SubNavItem[] = [
  {
    href: "/work",
    label: "لوحة وقائمة المهام",
    exact: true,
    matchPrefixes: ["/work/tasks"],
  },
  { href: "/work/meetings", label: "اجتماعات مجلس الإدارة والقرارات" },
];

export function WorkSubNav() {
  return <SubNavBar items={WORK_TABS} ariaLabel="أقسام العمل والقرارات" />;
}
