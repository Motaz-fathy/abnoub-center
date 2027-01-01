import { LogOut } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/shared/AppSidebar";
import { NotificationBell } from "@/components/shared/NotificationBell";
import { logoutAction } from "@/modules/admin/actions/auth-actions";

interface AppLayoutProps {
  userName: string;
  roleLabel: string;
  permissions: string[];
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function AppLayout({
  userName,
  roleLabel,
  permissions,
  title,
  actions,
  children,
}: AppLayoutProps) {
  return (
    <SidebarProvider>
      <AppSidebar
        userName={userName}
        roleLabel={roleLabel}
        permissions={permissions}
      />
      <SidebarInset className="min-w-0 overflow-x-clip">
        <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-b px-4 py-2">
          <SidebarTrigger />
          <Separator orientation="vertical" className="h-5" />
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold">
            {title}
          </h1>
          {actions && (
            <div className="order-last flex w-full flex-wrap items-center gap-2 md:order-0 md:w-auto">
              {actions}
            </div>
          )}
          <div className="flex shrink-0 items-center gap-1">
            <NotificationBell />
            <form action={logoutAction}>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon"
                      aria-label="تسجيل الخروج"
                      className="text-muted-foreground hover:text-destructive"
                    />
                  }
                >
                  <LogOut />
                </TooltipTrigger>
                <TooltipContent side="bottom">تسجيل الخروج</TooltipContent>
              </Tooltip>
            </form>
          </div>
        </header>
        <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 md:p-6">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
