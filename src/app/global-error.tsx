"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body className="bg-background text-foreground flex min-h-screen items-center justify-center p-6 font-sans">
        <div className="max-w-md space-y-4 rounded-xl border p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold">حدث خطأ في النظام</h1>
          <p className="text-sm opacity-75">
            نعتذر عن هذا العطل المؤقت. يمكنك إعادة تحميل الصفحة للمحاولة مرة أخرى.
          </p>
          <button
            type="button"
            onClick={reset}
            className="bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm font-medium"
          >
            إعادة المحاولة
          </button>
        </div>
      </body>
    </html>
  );
}
