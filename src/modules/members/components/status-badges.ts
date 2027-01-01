export const MEMBER_STATUS_META: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  PENDING: { label: "قيد التسجيل", variant: "secondary" },
  REVIEWED: { label: "تمت المراجعة", variant: "outline" },
  APPROVED_AWAITING_PAYMENT: { label: "معتمد بانتظار السداد", variant: "outline" },
  ACTIVE: { label: "عضو نشط", variant: "default" },
  EXPIRED: { label: "اشتراك منتهي", variant: "destructive" },
  SUSPENDED: { label: "موقوف", variant: "destructive" },
  REJECTED: { label: "مرفوض", variant: "destructive" },
};

export const ACTIVITY_LABELS: Record<string, string> = {
  sports: "رياضي",
  social: "اجتماعي",
  cultural: "ثقافي",
};
