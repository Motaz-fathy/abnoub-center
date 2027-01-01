import { redirect } from "next/navigation";
import { KeyRound } from "lucide-react";
import { getCurrentSession } from "@/lib/auth";
import { ChangePasswordForm } from "@/modules/admin/components/ChangePasswordForm";

export default async function ChangePasswordPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-[420px] space-y-5">
        <div className="space-y-1.5 text-center">
          <div className="mx-auto mb-2 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <KeyRound className="size-5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            تغيير كلمة المرور
          </h1>
          {session.user.mustChangePassword ? (
            <p className="text-xs font-medium text-destructive sm:text-sm">
              يجب تغيير كلمة المرور الافتراضية قبل استخدام النظام
            </p>
          ) : (
            <p className="text-xs text-muted-foreground sm:text-sm">
              تحديث كلمة مرور الحساب ({session.user.fullName})
            </p>
          )}
        </div>
        <ChangePasswordForm mandatory={session.user.mustChangePassword} />
      </div>
    </div>
  );
}
