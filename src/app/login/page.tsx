import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { LoginForm } from "@/modules/admin/components/LoginForm";
import { PLATFORM_NAME, PRINT_HEADER_LINES } from "@/lib/brand";

export default async function LoginPage() {
  const session = await getCurrentSession();
  if (session) {
    redirect(session.user.mustChangePassword ? "/change-password" : "/");
  }

  return (
    <div className="bg-muted/40 flex min-h-screen flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-1 text-center">
          <p className="text-muted-foreground text-xs">{PRINT_HEADER_LINES[0]}</p>
          <h1 className="text-primary text-2xl font-bold">{PLATFORM_NAME}</h1>
          <p className="text-muted-foreground text-sm">
            تسجيل الدخول إلى النظام الداخلي للمركز
          </p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
