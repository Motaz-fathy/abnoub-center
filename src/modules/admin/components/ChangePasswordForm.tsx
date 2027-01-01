"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { KeyRound } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/shared/FormField";
import { changePasswordSchema } from "@/modules/admin/schemas/admin-schemas";
import { changePasswordAction } from "@/modules/admin/actions/auth-actions";

type Values = z.infer<typeof changePasswordSchema>;

export function ChangePasswordForm({ mandatory }: { mandatory: boolean }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(changePasswordSchema),
  });

  async function onSubmit(values: Values) {
    setServerError(null);
    const res = await changePasswordAction(values);
    if (!res.ok) {
      setServerError(res.error);
      return;
    }
    toast.success("تم تحديث كلمة المرور بنجاح");
    router.push("/");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="text-primary size-5" />
          كلمة المرور الجديدة (10 أحرف على الأقل)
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
            htmlFor="currentPassword"
            label="كلمة المرور الحالية"
            error={errors.currentPassword?.message}
            required
          >
            <Input
              id="currentPassword"
              type="password"
              dir="auto"
              autoComplete="current-password"
              {...register("currentPassword")}
            />
          </FormField>

          <FormField
            htmlFor="newPassword"
            label="كلمة المرور الجديدة"
            error={errors.newPassword?.message}
            required
          >
            <Input
              id="newPassword"
              type="password"
              dir="auto"
              autoComplete="new-password"
              {...register("newPassword")}
            />
          </FormField>

          <FormField
            htmlFor="confirmPassword"
            label="تأكيد كلمة المرور الجديدة"
            error={errors.confirmPassword?.message}
            required
          >
            <Input
              id="confirmPassword"
              type="password"
              dir="auto"
              autoComplete="new-password"
              {...register("confirmPassword")}
            />
          </FormField>

          <div className="flex items-center gap-2">
            <Button type="submit" className="flex-1" disabled={isSubmitting}>
              {isSubmitting ? "جاري الحفظ..." : "حفظ كلمة المرور"}
            </Button>
            {!mandatory && (
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link href="/" />}
              >
                رجوع
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
