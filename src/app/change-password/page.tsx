import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { ChangePasswordForm } from "@/modules/admin/components/ChangePasswordForm";

export default async function ChangePasswordPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  return (
    <div className="bg-muted/40 flex min-h-screen flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="space-y-1 text-center">
          <h1 className="text-primary text-xl font-bold">تغيير كلمة المرور</h1>
          {session.user.mustChangePassword ? (
            <p className="text-destructive text-sm font-medium">
              يجب تغيير كلمة المرور الافتراضية قبل استخدام النظام
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">
              تحديث كلمة مرور الحساب ({session.user.fullName})
            </p>
          )}
        </div>
        <ChangePasswordForm mandatory={session.user.mustChangePassword} />
      </div>
    </div>
  );
}
