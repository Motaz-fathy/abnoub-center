"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  UserCheck,
  Settings,
  FileSearch,
  KeyRound,
  IdCard,
  FolderArchive,
  Wallet,
  Boxes,
  ClipboardList,
  BarChart3,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { PLATFORM_SHORT_NAME } from "@/lib/brand";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  requiredAnyPermissions?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "لوحة المتابعة", icon: LayoutDashboard },
  {
    href: "/members",
    label: "العضويات والاشتراكات",
    icon: IdCard,
    requiredAnyPermissions: ["members.member.view"],
  },
  {
    href: "/archive",
    label: "الأرشيف والمراسلات",
    icon: FolderArchive,
    requiredAnyPermissions: ["archive.letter.view"],
  },
  {
    href: "/finance",
    label: "الإدارة المالية",
    icon: Wallet,
    requiredAnyPermissions: [
      "finance.receipt.view",
      "finance.voucher.view",
      "finance.budget.view",
    ],
  },
  {
    href: "/warehouse",
    label: "المخازن والعهد",
    icon: Boxes,
    requiredAnyPermissions: ["warehouse.item.view", "warehouse.document.view"],
  },
  {
    href: "/work",
    label: "العمل والقرارات",
    icon: ClipboardList,
    requiredAnyPermissions: ["work.task.view", "work.meeting.view"],
  },
  {
    href: "/reports",
    label: "التقارير",
    icon: BarChart3,
    requiredAnyPermissions: [
      "finance.budget.view",
      "finance.receipt.view",
      "members.member.view",
      "warehouse.item.view",
      "archive.letter.view",
      "work.task.view",
    ],
  },
  {
    href: "/admin/users",
    label: "المستخدمون",
    icon: Users,
    requiredAnyPermissions: ["users.account.view", "users.account.manage"],
  },
  {
    href: "/admin/roles",
    label: "الأدوار والصلاحيات",
    icon: ShieldCheck,
    requiredAnyPermissions: [
      "roles.assignment.view",
      "roles.assignment.manage",
    ],
  },
  {
    href: "/admin/delegations",
    label: "التفويضات",
    icon: UserCheck,
    requiredAnyPermissions: [
      "delegations.approval.view",
      "delegations.approval.manage",
    ],
  },
  {
    href: "/admin/settings",
    label: "الإعدادات",
    icon: Settings,
    requiredAnyPermissions: ["settings.system.view", "settings.system.manage"],
  },
  {
    href: "/audit",
    label: "سجل التدقيق",
    icon: FileSearch,
    requiredAnyPermissions: [
      "audit.log.view_all",
      "audit.log.view_technical",
      "audit.log.view_department",
    ],
  },
];

interface AppSidebarProps {
  userName: string;
  roleLabel: string;
  permissions: string[];
}

export function AppSidebar({
  userName,
  roleLabel,
  permissions,
}: AppSidebarProps) {
  const pathname = usePathname();
  const permSet = new Set(permissions);

  const visibleItems = NAV_ITEMS.filter(
    (item) =>
      !item.requiredAnyPermissions ||
      item.requiredAnyPermissions.some((p) => permSet.has(p)),
  );

  return (
    <Sidebar side="right" collapsible="icon">
      <SidebarHeader>
        <div className="flex flex-col gap-0.5 px-2 py-2 group-data-[collapsible=icon]:hidden">
          <span className="text-primary text-sm font-bold leading-snug">
            {PLATFORM_SHORT_NAME}
          </span>
          <span className="text-muted-foreground text-[11px]">
            مديرية الشباب والرياضة بأسيوط
          </span>
        </div>
        <div className="bg-primary text-primary-foreground mx-auto hidden size-8 items-center justify-center rounded-lg text-xs font-bold group-data-[collapsible=icon]:flex">
          أب
        </div>
      </SidebarHeader>

      <SidebarSeparator />

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>القائمة الرئيسية</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleItems.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <SidebarMenuItem key={item.href}>
                    {isActive && (
                      <span className="bg-sidebar-primary absolute inset-y-1.5 start-s-0 w-0.5 rounded-full" />
                    )}
                    <SidebarMenuButton
                      render={<Link href={item.href} />}
                      isActive={isActive}
                      tooltip={item.label}
                    >
                      <item.icon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarSeparator />

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="تغيير كلمة المرور"
              className="h-auto py-2"
              isActive={pathname === "/change-password"}
              render={<Link href="/change-password" />}
            >
              <div className="bg-sidebar-primary text-sidebar-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                {userName.charAt(0)}
              </div>
              <div className="flex min-w-0 flex-col text-start">
                <span className="truncate text-xs font-semibold">
                  {userName}
                </span>
                <span className="text-muted-foreground truncate text-[10px]">
                  {roleLabel}
                </span>
              </div>
              <KeyRound className="text-muted-foreground ms-auto size-3.5 shrink-0" />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
