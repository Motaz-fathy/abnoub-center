"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { LockKeyhole } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/shared/FormField";
import { loginSchema } from "@/modules/admin/schemas/admin-schemas";
import { loginAction } from "@/modules/admin/actions/auth-actions";

type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginValues) {
    setServerError(null);
    try {
      const res = await loginAction(values);
      if (!res.ok) {
        setServerError(res.error);
        return;
      }
      router.push(res.data.mustChangePassword ? "/change-password" : "/");
      router.refresh();
    } catch {
      setServerError(
        "تم تحديث النظام مؤخراً — جاري تحديث الصفحة، يرجى المحاولة مرة أخرى.",
      );
      setTimeout(() => window.location.reload(), 1200);
    }
  }

  return (
    <Card className="border-border/90 shadow-[0_2px_8px_rgba(20,27,24,0.04)]">
      <CardHeader className="border-b border-border/60 pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <LockKeyhole className="size-4 text-primary" />
          <span>بيانات الدخول</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-4">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {serverError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/25 bg-destructive/8 p-3 text-xs font-medium text-destructive"
            >
              {serverError}
            </div>
          )}

          <FormField
            htmlFor="username"
            label="اسم المستخدم"
            error={errors.username?.message}
            required
          >
            <Input
              id="username"
              dir="auto"
              autoComplete="username"
              placeholder="اسم المستخدم (عربي أو إنجليزي)"
              {...register("username")}
            />
          </FormField>

          <FormField
            htmlFor="password"
            label="كلمة المرور"
            error={errors.password?.message}
            required
          >
            <Input
              id="password"
              type="password"
              dir="auto"
              autoComplete="current-password"
              {...register("password")}
            />
          </FormField>

          <Button type="submit" className="h-10 w-full font-medium" disabled={isSubmitting}>
            {isSubmitting ? "جاري التحقق..." : "دخول إلى المنصة"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
