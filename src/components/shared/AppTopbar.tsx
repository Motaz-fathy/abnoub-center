"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, KeyRound, LogOut, UserCircle2 } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NotificationBell } from "@/components/shared/NotificationBell";
import { buildBreadcrumbs } from "@/lib/navigation";
import { logoutAction } from "@/modules/admin/actions/auth-actions";

interface AppTopbarProps {
  userName: string;
  roleLabel: string;
}

export function AppTopbar({ userName, roleLabel }: AppTopbarProps) {
  const pathname = usePathname();
  const breadcrumbs = buildBreadcrumbs(pathname);

  return (
    <header className="no-print sticky top-0 z-20 flex h-11 shrink-0 items-center gap-2 border-b border-border/80 bg-background/90 px-3 backdrop-blur-md md:px-5">
      <SidebarTrigger className="size-8 shrink-0 text-muted-foreground hover:text-foreground" />
      <Separator orientation="vertical" className="h-4" />

      {/* Dynamic RTL Breadcrumbs */}
      <nav
        aria-label="مسار التنقل"
        className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden text-xs sm:text-[13px]"
      >
        {breadcrumbs.map((crumb, idx) => {
          const isLast = idx === breadcrumbs.length - 1;
          return (
            <span key={`${crumb.label}-${idx}`} className="flex min-w-0 items-center gap-1">
              {idx > 0 && (
                <ChevronLeft
                  className="size-3.5 shrink-0 text-muted-foreground/60"
                  aria-hidden="true"
                />
              )}
              {crumb.href && !isLast ? (
                <Link
                  href={crumb.href}
                  className="truncate text-muted-foreground transition-colors hover:text-foreground"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span className="truncate font-medium text-foreground">
                  {crumb.label}
                </span>
              )}
            </span>
          );
        })}
      </nav>

      {/* Right-hand / End controls */}
      <div className="flex shrink-0 items-center gap-1.5">
        <NotificationBell />

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                className="h-8 gap-2 px-2 text-xs font-medium text-foreground hover:bg-muted"
              />
            }
          >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/12 text-[11px] font-semibold text-primary">
              {userName.charAt(0)}
            </span>
            <span className="hidden max-w-[140px] truncate sm:inline">
              {userName}
            </span>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-foreground">
                    {userName}
                  </span>
                  <span className="truncate text-[11px] text-muted-foreground">
                    {roleLabel}
                  </span>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href="/change-password" />}>
              <KeyRound className="size-3.5" />
              <span>تغيير كلمة المرور</span>
            </DropdownMenuItem>
            <DropdownMenuItem render={<Link href="/" />}>
              <UserCircle2 className="size-3.5" />
              <span>لوحة المتابعة</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <form action={logoutAction} className="w-full">
              <button
                type="submit"
                className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
              >
                <LogOut className="size-3.5" />
                <span>تسجيل الخروج</span>
              </button>
            </form>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
