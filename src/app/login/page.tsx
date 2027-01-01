import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getCurrentSession } from "@/lib/auth";
import { LoginForm } from "@/modules/admin/components/LoginForm";
import { PLATFORM_NAME, PRINT_HEADER_LINES } from "@/lib/brand";

export default async function LoginPage() {
  const session = await getCurrentSession();
  if (session) {
    redirect(session.user.mustChangePassword ? "/change-password" : "/");
  }

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-12">
      {/* Institutional Brand Side Panel (Desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#14452F] p-10 text-white lg:col-span-5 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to left, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg border border-gold/50 bg-white/10 text-sm font-bold text-white">
            أب
          </div>
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-white/75">{PRINT_HEADER_LINES[0]}</p>
            <p className="text-xs text-white/60">{PRINT_HEADER_LINES[1]}</p>
          </div>
        </div>

        <div className="relative z-10 space-y-5">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-gold/40 bg-gold/15 px-2.5 py-1 text-xs font-medium text-[#E9D193]">
            <ShieldCheck className="size-3.5" />
            <span>نظام الإدارة المؤسسي الداخلي</span>
          </div>
          <h1 className="text-3xl font-bold leading-snug tracking-tight text-white">
            {PLATFORM_NAME}
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-white/75">
            منصة موحّدة لإدارة العضويات والاشتراكات، الميزانية والإيصالات، الأرشيف
            والمراسلات، المخازن والعهد، وقرارات مجلس الإدارة وفق ضوابط الرقابة والتدقيق.
          </p>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-5 text-xs text-white/60">
          <span>محافظة أسيوط — إدارة شباب أبنوب</span>
          <span>سجل تدقيق محمي بالكامل</span>
        </div>
      </aside>

      {/* Login Form Column */}
      <main className="flex flex-col items-center justify-center p-6 sm:p-10 lg:col-span-7">
        <div className="w-full max-w-[400px] space-y-6">
          <div className="space-y-1.5 text-center lg:text-start">
            <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground lg:hidden">
              أب
            </div>
            <p className="text-xs font-medium text-muted-foreground lg:hidden">
              {PRINT_HEADER_LINES[0]}
            </p>
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              تسجيل الدخول
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              أدخل اسم المستخدم وكلمة المرور للوصول إلى لوحة المتابعة الخاصة بدورك
            </p>
          </div>

          <LoginForm />

          <p className="text-center text-[11px] text-muted-foreground lg:text-start">
            جميع عمليات الدخول والنشاط مسجّلة في سجل التدقيق الرسمي للمركز.
          </p>
        </div>
      </main>
    </div>
  );
}
