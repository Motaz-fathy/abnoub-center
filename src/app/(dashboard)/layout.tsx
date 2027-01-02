import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/shared/AppSidebar";
import { AppTopbar } from "@/components/shared/AppTopbar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (session.user.mustChangePassword) {
    redirect("/change-password");
  }

  const roleLabel = session.roleNamesAr.join("، ");

  return (
    <SidebarProvider>
      <AppSidebar
        userName={session.user.fullName}
        roleLabel={roleLabel}
        permissions={Array.from(session.permissions)}
      />
      <SidebarInset className="min-w-0 overflow-x-clip bg-background">
        <AppTopbar userName={session.user.fullName} roleLabel={roleLabel} />
        <main className="mx-auto flex w-full max-w-360 min-w-0 flex-1 flex-col gap-3.5 p-3 md:p-4 lg:p-5">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
