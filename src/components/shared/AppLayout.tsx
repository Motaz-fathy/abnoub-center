import { PageHeader } from "@/components/shared/PageHeader";

interface AppLayoutProps {
  userName?: string;
  roleLabel?: string;
  permissions?: string[];
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Page-level wrapper rendered inside the persistent DashboardLayout shell.
 * Keeps full prop compatibility across all pages while rendering only the
 * consistent PageHeader and page body so the Sidebar and Topbar never remount.
 */
export function AppLayout({
  title,
  description,
  actions,
  children,
}: AppLayoutProps) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3.5">
      <PageHeader title={title} description={description} actions={actions} />
      {children}
    </div>
  );
}
