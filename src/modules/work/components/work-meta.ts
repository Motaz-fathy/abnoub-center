export const TASK_STATUS_META: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  NEW: { label: "جديدة", variant: "secondary" },
  IN_PROGRESS: { label: "قيد التنفيذ", variant: "outline" },
  DONE: { label: "منجزة (بانتظار التحقق)", variant: "default" },
  VERIFIED: { label: "معتمدة ومغلقة", variant: "default" },
};

export const MEETING_STATUS_LABELS: Record<string, string> = {
  SCHEDULED: "مجدول",
  HELD: "انعقد",
  CLOSED: "مغلق",
};

export const DECISION_STATUS_LABELS: Record<string, string> = {
  OPEN: "مفتوح",
  IN_PROGRESS: "قيد التنفيذ",
  IMPLEMENTED: "مُنفَّذ",
  CANCELLED: "ملغى",
};
