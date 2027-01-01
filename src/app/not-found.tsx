import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6" dir="rtl">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="bg-primary/10 text-primary mx-auto mb-2 flex size-12 items-center justify-center rounded-full">
            <FileQuestion className="size-6" />
          </div>
          <CardTitle>الصفحة غير موجودة (404)</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            لم نتمكن من العثور على الصفحة المطلوبة أو ربما تم نقلها.
          </p>
        </CardContent>
        <CardFooter className="justify-center">
          <Button nativeButton={false} render={<Link href="/" />}>
            العودة إلى لوحة المتابعة
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
