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
    const res = await loginAction(values);
    if (!res.ok) {
      setServerError(res.error);
      return;
    }
    router.push(res.data.mustChangePassword ? "/change-password" : "/");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <LockKeyhole className="text-primary size-5" />
          بيانات الدخول
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {serverError && (
            <div
              role="alert"
              className="border-destructive/30 bg-destructive/10 text-destructive rounded-md border p-3 text-sm"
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
              placeholder="admin"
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

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "جاري التحقق..." : "دخول"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
