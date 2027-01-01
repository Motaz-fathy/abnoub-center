export interface BreadcrumbItem {
  label: string;
  href?: string;
}

const ROUTE_LABELS: Record<string, string> = {
  members: "العضويات والاشتراكات",
  new: "جديد",
  settings: "الإعدادات",
  print: "طباعة",
  card: "كارنيه العضوية",
  archive: "الأرشيف والمراسلات",
  parties: "الجهات الخارجية",
  finance: "الإدارة المالية",
  receipts: "دفتر الإيصالات",
  vouchers: "أذون الصرف",
  approvals: "صندوق الاعتمادات",
  budget: "الميزانية 2026/2027",
  activities: "خطط الأنشطة",
  accounts: "الحسابات والخزينة",
  import: "استيراد Excel",
  warehouse: "المخازن والعهد",
  items: "دليل الأصناف",
  documents: "مستندات المخازن",
  custody: "العهد المستديمة",
  counts: "الجرد المخزني",
  work: "العمل والقرارات",
  meetings: "الاجتماعات والقرارات",
  tasks: "تفاصيل المهمة",
  reports: "التقارير والتصدير",
  admin: "الإدارة",
  users: "المستخدمون",
  roles: "الأدوار والصلاحيات",
  delegations: "تفويضات الاعتماد",
  audit: "سجل التدقيق",
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildBreadcrumbs(pathname: string): BreadcrumbItem[] {
  if (!pathname || pathname === "/") {
    return [{ label: "لوحة المتابعة" }];
  }

  const segments = pathname.split("/").filter(Boolean);
  const crumbs: BreadcrumbItem[] = [{ label: "الرئيسية", href: "/" }];

  let currentPath = "";
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    currentPath += `/${seg}`;
    const isLast = i === segments.length - 1;

    if (seg === "admin" && !isLast) {
      crumbs.push({ label: ROUTE_LABELS.admin });
      continue;
    }

    const label = UUID_REGEX.test(seg)
      ? "التفاصيل"
      : (ROUTE_LABELS[seg] ?? seg);

    crumbs.push({
      label,
      href: isLast ? undefined : currentPath,
    });
  }

  return crumbs;
}
