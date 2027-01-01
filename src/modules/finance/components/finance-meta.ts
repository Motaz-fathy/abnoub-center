export const RECEIPT_STATUS_META: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  DRAFT: { label: "مسودة", variant: "secondary" },
  POSTED: { label: "مرحّل", variant: "default" },
  REVERSED: { label: "معكوس", variant: "destructive" },
  CANCELLED: { label: "ملغى", variant: "destructive" },
};

export const VOUCHER_STATUS_META: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  DRAFT: { label: "مسودة", variant: "secondary" },
  SUBMITTED: { label: "مقدّم لأمين الصندوق", variant: "outline" },
  TREASURER_REVIEWED: { label: "مراجَع من أمين الصندوق", variant: "outline" },
  DIRECTOR_REVIEWED: { label: "مراجَع من المدير التنفيذي", variant: "outline" },
  APPROVED: { label: "معتمد للصرف", variant: "default" },
  PAID: { label: "تم الصرف", variant: "default" },
  REVERSED: { label: "معكوس", variant: "destructive" },
  CANCELLED: { label: "ملغى", variant: "destructive" },
};

export const METHOD_LABELS: Record<string, string> = {
  CASH: "نقدي",
  BANK_TRANSFER: "تحويل بنكي",
  CHECK: "شيك",
};

export const AGE_GROUP_LABELS: Record<string, string> = {
  VANGUARDS: "طلائع",
  YOUTH: "شباب",
  FAMILY: "أسرية",
  ALL: "جميع المراحل",
};

export const ACTIVITY_STATUS_LABELS: Record<string, string> = {
  PLANNED: "مخطط",
  IN_PROGRESS: "قيد التنفيذ",
  COMPLETED: "مكتمل",
  CANCELLED: "ملغى",
};
