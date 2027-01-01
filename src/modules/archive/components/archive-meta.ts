export const ARCHIVE_STATUS_META: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  REGISTERED: { label: "مقيد (وارد)", variant: "secondary" },
  ANNOTATED: { label: "مؤشَّر عليه", variant: "outline" },
  REFERRED: { label: "محال للتنفيذ", variant: "outline" },
  IN_PROGRESS: { label: "قيد التنفيذ", variant: "default" },
  CLOSED: { label: "مغلق", variant: "default" },
  DRAFT: { label: "مسودة (صادر)", variant: "secondary" },
  APPROVED: { label: "معتمد للإرسال", variant: "outline" },
  SENT: { label: "تم الإرسال", variant: "default" },
  CANCELLED: { label: "ملغى", variant: "destructive" },
};

export const PRIORITY_LABELS: Record<string, string> = {
  NORMAL: "عادي",
  URGENT: "عاجل",
  IMMEDIATE: "عاجل جداً",
};

export const PARTY_TYPE_LABELS: Record<string, string> = {
  MINISTRY: "وزارة",
  DIRECTORATE: "مديرية / إدارة شباب",
  GOVERNMENT: "جهة حكومية",
  CLUB_CENTER: "مركز شباب / نادٍ",
  SUPPLIER: "مورد / شركة",
  INDIVIDUAL: "فرد",
  OTHER: "أخرى",
};
