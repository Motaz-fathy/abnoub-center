"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6" dir="rtl">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="bg-destructive/10 text-destructive mx-auto mb-2 flex size-12 items-center justify-center rounded-full">
            <AlertTriangle className="size-6" />
          </div>
          <CardTitle>حدث خطأ غير متوقع أثناء تحميل الصفحة</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            تعذر إتمام الطلب حالياً. يرجى إعادة المحاولة أو العودة إلى لوحة المتابعة الرئيسية.
          </p>
        </CardContent>
        <CardFooter className="flex justify-center gap-2">
          <Button onClick={reset}>
            <RotateCcw className="me-1.5 size-4" />
            إعادة المحاولة
          </Button>
          <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
            العودة للرئيسية
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
