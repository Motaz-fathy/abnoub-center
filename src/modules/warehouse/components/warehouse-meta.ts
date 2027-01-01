export const STOCK_DOC_TYPE_LABELS: Record<string, string> = {
  IN: "إذن إضافة",
  OUT: "إذن صرف",
  RETURN: "إذن مرتجع",
  ADJUST: "تسوية جردية",
};

export const STOCK_DOC_STATUS_META: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  DRAFT: { label: "مسودة", variant: "secondary" },
  APPROVED: { label: "معتمد (بانتظار التنفيذ)", variant: "outline" },
  EXECUTED: { label: "منفَّذ", variant: "default" },
  CANCELLED: { label: "ملغى", variant: "destructive" },
};

export const ITEM_TYPE_LABELS: Record<string, string> = {
  CONSUMABLE: "مستهلك",
  ASSET: "عهدة / أصل",
};
