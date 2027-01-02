"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
  ClipboardList,
  FileSearch,
  FolderArchive,
  IdCard,
  KeyRound,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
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
  useSidebar,
} from "@/components/ui/sidebar";
import { PLATFORM_SHORT_NAME } from "@/lib/brand";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  requiredAnyPermissions?: string[];
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "العمليات الأساسية",
    items: [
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
        requiredAnyPermissions: [
          "warehouse.item.view",
          "warehouse.document.view",
        ],
      },
      {
        href: "/work",
        label: "العمل والقرارات",
        icon: ClipboardList,
        requiredAnyPermissions: ["work.task.view", "work.meeting.view"],
      },
    ],
  },
  {
    label: "التقارير والتحليلات",
    items: [
      {
        href: "/reports",
        label: "التقارير والتصدير",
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
    ],
  },
  {
    label: "الإدارة والحوكمة",
    items: [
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
        requiredAnyPermissions: [
          "settings.system.view",
          "settings.system.manage",
        ],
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
  const { isMobile, setOpenMobile } = useSidebar();
  const permSet = new Set(permissions);

  useEffect(() => {
    if (isMobile) {
      setOpenMobile(false);
    }
  }, [pathname, isMobile, setOpenMobile]);

  const handleMobileNavClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) =>
        !item.requiredAnyPermissions ||
        item.requiredAnyPermissions.some((p) => permSet.has(p)),
    ),
  })).filter((group) => group.items.length > 0);

  return (
    <Sidebar side="right" collapsible="icon" className="border-sidebar-border">
      <SidebarHeader className="px-3 py-3">
        <Link
          href="/"
          onClick={handleMobileNavClick}
          className="flex items-center gap-2.5 rounded-md px-1 py-0.5 transition-colors hover:bg-sidebar-accent/60 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
        >
          <div className="relative flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground shadow-xs">
            <span>أب</span>
            <span
              className="absolute -bottom-0.5 -start-s-0.5 size-2 rounded-full border border-sidebar bg-gold"
              aria-hidden="true"
            />
          </div>
          <div className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
            <span className="truncate text-[13px] font-semibold leading-tight text-foreground">
              {PLATFORM_SHORT_NAME}
            </span>
            <span className="truncate text-[11px] text-muted-foreground">
              مديرية الشباب والرياضة بأسيوط
            </span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarSeparator />

      <SidebarContent className="px-1.5 py-2">
        {visibleGroups.map((group, idx) => (
          <SidebarGroup key={group.label} className={idx > 0 ? "pt-3" : "pt-1"}>
            <SidebarGroupLabel className="px-2.5 text-[11px] font-medium text-muted-foreground/85">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {group.items.map((item) => {
                  const isActive =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname === item.href ||
                        pathname.startsWith(`${item.href}/`);
                  return (
                    <SidebarMenuItem key={item.href}>
                      {isActive && (
                        <span
                          className="absolute inset-y-1.5 start-s-0 w-0.75 rounded-full bg-primary"
                          aria-hidden="true"
                        />
                      )}
                      <SidebarMenuButton
                        render={<Link href={item.href} onClick={handleMobileNavClick} />}
                        isActive={isActive}
                        tooltip={item.label}
                        className="h-8 rounded-md px-2.5 text-[13px] font-medium transition-colors data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground"
                      >
                        <item.icon className="size-4 shrink-0 opacity-85" />
                        <span className="truncate">{item.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarSeparator />

      <SidebarFooter className="p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="تغيير كلمة المرور"
              className="h-auto rounded-md px-2 py-2 hover:bg-sidebar-accent/70"
              isActive={pathname === "/change-password"}
              render={<Link href="/change-password" onClick={handleMobileNavClick} />}
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/12 text-xs font-semibold text-primary">
                {userName.charAt(0)}
              </div>
              <div className="flex min-w-0 flex-col text-start group-data-[collapsible=icon]:hidden">
                <span className="truncate text-xs font-semibold text-foreground">
                  {userName}
                </span>
                <span className="truncate text-[10px] text-muted-foreground">
                  {roleLabel}
                </span>
              </div>
              <KeyRound className="ms-auto size-3.5 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
