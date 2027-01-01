"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Ban,
  CheckCircle2,
  FileText,
  Forward,
  Lock,
  MessageSquarePlus,
  Play,
  Reply,
  Send,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatCairoDateTime } from "@/lib/dates";
import {
  annotateCorrespondenceAction,
  approveOutgoingAction,
  cancelCorrespondenceAction,
  closeCorrespondenceAction,
  completeReferralAction,
  markOutgoingSentAction,
  referCorrespondenceAction,
  startCorrespondenceAction,
} from "@/modules/archive/actions/archive-actions";
import {
  ARCHIVE_STATUS_META,
  PRIORITY_LABELS,
} from "@/modules/archive/components/archive-meta";

interface DetailProps {
  detail: {
    letter: {
      id: string;
      number: string;
      direction: string;
      externalRef: string | null;
      subject: string;
      summary: string | null;
      docDate: string;
      registeredAt: Date;
      priority: string;
      confidentiality: string;
      dueAt: string | null;
      status: string;
      statusReason: string | null;
      annotation: string | null;
      annotatedByName: string | null;
      annotatedAt: Date | null;
      sentAt: Date | null;
      sentMethod: string | null;
      version: number;
      createdById: string | null;
      isOverdue: boolean;
    };
    party: { id: string; name: string; type: string; phone: string | null; address: string | null };
    files: {
      id: string;
      originalName: string;
      mime: string;
      size: number;
      documentKind: string | null;
      createdAt: Date;
    }[];
    referrals: {
      id: string;
      fromUserName: string;
      toUserId: string;
      toUserName: string;
      note: string;
      dueAt: string | null;
      completedAt: Date | null;
      completionNote: string | null;
      createdAt: Date;
    }[];
    replyTo: { id: string; number: string; subject: string } | null;
    replies: { id: string; number: string; subject: string; status: string }[];
    activeUsers: { id: string; fullName: string; username: string }[];
  };
  currentUserId: string;
  permissions: string[];
}

export function CorrespondenceDetailClient({ detail, currentUserId, permissions }: DetailProps) {
  const router = useRouter();
  const permSet = new Set(permissions);
  const { letter, party } = detail;

  const isIncoming = letter.direction === "INCOMING";
  const isFinal = letter.status === "CLOSED" || letter.status === "SENT" || letter.status === "CANCELLED";
  const isCreator = letter.createdById === currentUserId;

  const canUpload =
    !isFinal &&
    (permSet.has("archive.letter.register") ||
      permSet.has("archive.letter.follow") ||
      permSet.has("archive.letter.assign"));
  const canAnnotate =
    isIncoming && !isFinal && permSet.has("archive.letter.annotate");
  const canRefer =
    isIncoming && !isFinal && permSet.has("archive.letter.assign");
  const canStart =
    isIncoming && letter.status === "REFERRED" && permSet.has("archive.letter.follow");
  const canClose =
    isIncoming &&
    (letter.status === "ANNOTATED" || letter.status === "REFERRED" || letter.status === "IN_PROGRESS") &&
    permSet.has("archive.letter.follow");
  const canApproveOutgoing =
    !isIncoming &&
    letter.status === "DRAFT" &&
    permSet.has("archive.letter.approve_outgoing") &&
    !isCreator;
  const canMarkSent =
    !isIncoming && letter.status === "APPROVED" && permSet.has("archive.letter.follow");
  const canCancel = !isFinal && permSet.has("archive.letter.register");

  const [uploading, setUploading] = useState(false);
  const [modal, setModal] = useState<
    null | "annotate" | "refer" | "close" | "approve" | "sent" | "cancel" | "completeRef"
  >(null);
  const [activeRefId, setActiveRefId] = useState<string | null>(null);
  const [textInput, setTextInput] = useState("");
  const [referToUserId, setReferToUserId] = useState("");
  const [referDueAt, setReferDueAt] = useState(letter.dueAt ?? "");
  const [busy, setBusy] = useState(false);

  async function handleMultiPageUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    let successCount = 0;
    try {
      for (const file of Array.from(fileList)) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("entityType", "CORRESPONDENCE");
        fd.append("entityId", letter.id);
        fd.append("documentKind", "LETTER_PAGE");

        try {
          const res = await fetch("/api/files/upload", { method: "POST", body: fd });
          if (res.status === 413) {
            toast.error(
              `${file.name}: حجم الملف يتجاوز الحد المسموح به (4 ميجابايت على الاستضافة السحابية)`,
            );
            continue;
          }

          let json: { ok?: boolean; error?: string } | null = null;
          const contentType = res.headers.get("content-type") ?? "";
          if (contentType.includes("application/json")) {
            try {
              json = (await res.json()) as { ok?: boolean; error?: string };
            } catch {
              json = null;
            }
          } else {
            try {
              const text = await res.text();
              json = text.trim().startsWith("{")
                ? (JSON.parse(text) as { ok?: boolean; error?: string })
                : null;
            } catch {
              json = null;
            }
          }

          if (!res.ok || !json?.ok) {
            toast.error(`${file.name}: ${json?.error ?? "فشل الرفع"}`);
          } else {
            successCount += 1;
          }
        } catch {
          toast.error(`${file.name}: تعذر الاتصال بالخادم أثناء الرفع`);
        }
      }
      if (successCount > 0) {
        toast.success(`تم رفع ${successCount} ملف/صفحة بنجاح`);
        router.refresh();
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleStartWork() {
    setBusy(true);
    const res = await startCorrespondenceAction({
      correspondenceId: letter.id,
      version: letter.version,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تحويل المراسلة إلى قيد التنفيذ");
    router.refresh();
  }

  async function handleModalSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!modal) return;
    setBusy(true);
    let res: { ok: boolean; error?: string } = { ok: false, error: "إجراء غير معروف" };

    if (modal === "annotate") {
      res = await annotateCorrespondenceAction({
        correspondenceId: letter.id,
        version: letter.version,
        annotation: textInput,
      });
    } else if (modal === "refer") {
      res = await referCorrespondenceAction({
        correspondenceId: letter.id,
        version: letter.version,
        toUserId: referToUserId,
        note: textInput,
        dueAt: referDueAt || null,
      });
    } else if (modal === "close") {
      res = await closeCorrespondenceAction({
        correspondenceId: letter.id,
        version: letter.version,
        note: textInput,
      });
    } else if (modal === "approve") {
      res = await approveOutgoingAction({
        correspondenceId: letter.id,
        version: letter.version,
        comment: textInput || null,
      });
    } else if (modal === "sent") {
      res = await markOutgoingSentAction({
        correspondenceId: letter.id,
        version: letter.version,
        sentMethod: textInput,
      });
    } else if (modal === "cancel") {
      res = await cancelCorrespondenceAction({
        correspondenceId: letter.id,
        version: letter.version,
        reason: textInput,
      });
    } else if (modal === "completeRef" && activeRefId) {
      res = await completeReferralAction({
        referralId: activeRefId,
        completionNote: textInput,
      });
    }

    setBusy(false);
    if (!res.ok) {
      toast.error(res.error ?? "تعذر تنفيذ الإجراء");
      return;
    }
    toast.success("تم تنفيذ الإجراء بنجاح");
    setModal(null);
    setTextInput("");
    setActiveRefId(null);
    router.refresh();
  }

  const statusMeta = ARCHIVE_STATUS_META[letter.status] ?? {
    label: letter.status,
    variant: "outline" as const,
  };

  return (
    <div className="space-y-4">
      {/* Header & Workflow Actions */}
      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-primary font-mono text-sm font-bold" dir="ltr">
                  {letter.number}
                </span>
                <Badge variant="outline">{isIncoming ? "وارد" : "صادر"}</Badge>
                <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                <Badge variant="secondary">{PRIORITY_LABELS[letter.priority]}</Badge>
                {letter.confidentiality === "CONFIDENTIAL" && (
                  <Badge variant="destructive">
                    <Lock className="size-3" />
                    سري
                  </Badge>
                )}
                {letter.isOverdue && <Badge variant="destructive">متأخر عن الموعد</Badge>}
              </div>
              <h2 className="text-lg font-bold">{letter.subject}</h2>
              <p className="text-muted-foreground text-xs">
                الجهة: <strong>{party.name}</strong> — تاريخ الخطاب: {letter.docDate} — تاريخ القيد:{" "}
                {formatCairoDateTime(letter.registeredAt)}
                {letter.externalRef ? ` — الرقم الإشاري: ${letter.externalRef}` : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canAnnotate && (
                <Button size="sm" onClick={() => setModal("annotate")}>
                  <MessageSquarePlus className="size-4" />
                  تأشير
                </Button>
              )}
              {canRefer && (
                <Button size="sm" variant="outline" onClick={() => setModal("refer")}>
                  <Forward className="size-4" />
                  إحالة
                </Button>
              )}
              {canStart && (
                <Button size="sm" variant="outline" disabled={busy} onClick={handleStartWork}>
                  <Play className="size-4" />
                  بدء التنفيذ
                </Button>
              )}
              {canClose && (
                <Button size="sm" onClick={() => setModal("close")}>
                  <CheckCircle2 className="size-4" />
                  إغلاق المراسلة
                </Button>
              )}
              {canApproveOutgoing && (
                <Button size="sm" onClick={() => setModal("approve")}>
                  <CheckCircle2 className="size-4" />
                  اعتماد الصادر
                </Button>
              )}
              {canMarkSent && (
                <Button size="sm" onClick={() => setModal("sent")}>
                  <Send className="size-4" />
                  تسجيل الإرسال
                </Button>
              )}
              {isIncoming && permSet.has("archive.letter.register") && (
                <Button
                  size="sm"
                  variant="outline"
                  nativeButton={false}
                  render={<Link href={`/archive/new?replyToId=${letter.id}`} />}
                >
                  <Reply className="size-4" />
                  إنشاء رد صادر
                </Button>
              )}
              {canCancel && (
                <Button size="sm" variant="destructive" onClick={() => setModal("cancel")}>
                  <Ban className="size-4" />
                  إلغاء
                </Button>
              )}
            </div>
          </div>

          {letter.summary && (
            <div className="bg-muted/50 rounded-md p-3 text-sm">{letter.summary}</div>
          )}

          {letter.annotation && (
            <div className="border-primary/30 bg-primary/5 rounded-md border p-3 text-sm">
              <div className="text-primary text-xs font-bold">
                التأشيرة ({letter.annotatedByName ?? "—"} — {formatCairoDateTime(letter.annotatedAt)}):
              </div>
              <p className="mt-1">{letter.annotation}</p>
            </div>
          )}

          {letter.sentAt && (
            <div className="text-xs text-green-700 dark:text-green-400">
              تم الإرسال في {formatCairoDateTime(letter.sentAt)} — الوسيلة: {letter.sentMethod}
            </div>
          )}

          {letter.statusReason && (
            <div className="text-muted-foreground text-xs">
              ملاحظة الحالة: {letter.statusReason}
            </div>
          )}

          {(detail.replyTo || detail.replies.length > 0) && (
            <div className="flex flex-wrap gap-3 border-t pt-3 text-xs">
              {detail.replyTo && (
                <div>
                  رداً على الوارد:{" "}
                  <Link
                    href={`/archive/${detail.replyTo.id}`}
                    className="text-primary font-semibold hover:underline"
                  >
                    {detail.replyTo.number} — {detail.replyTo.subject}
                  </Link>
                </div>
              )}
              {detail.replies.length > 0 && (
                <div>
                  الردود الصادرة:{" "}
                  {detail.replies.map((r) => (
                    <Link
                      key={r.id}
                      href={`/archive/${r.id}`}
                      className="text-primary me-2 font-semibold hover:underline"
                    >
                      {r.number}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Multi-page Attachments */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">المرفقات والصفحات المصوّرة ({detail.files.length})</CardTitle>
              <CardDescription>يمكنك تحديد عدة صفحات دفعة واحدة (PDF / JPG / PNG)</CardDescription>
            </div>
            {canUpload && (
              <label className="cursor-pointer">
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => handleMultiPageUpload(e.target.files)}
                />
                <span className="bg-primary text-primary-foreground inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium">
                  <Upload className="size-3.5" />
                  {uploading ? "جاري الرفع..." : "رفع صفحات"}
                </span>
              </label>
            )}
          </CardHeader>
          <CardContent className="space-y-2">
            {detail.files.length === 0 ? (
              <p className="text-muted-foreground text-sm">لا توجد مرفقات مصوّرة بعد.</p>
            ) : (
              detail.files.map((f, idx) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="text-primary size-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        صفحة {idx + 1}: {f.originalName}
                      </div>
                      <div className="text-muted-foreground text-xs">
                        {(f.size / 1024).toFixed(1)} KB — {formatCairoDateTime(f.createdAt)}
                      </div>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    nativeButton={false}
                    render={<a href={`/api/files/${f.id}`} target="_blank" rel="noreferrer" />}
                  >
                    عرض
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Referral Timeline */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">الخط الزمني للإحالات ({detail.referrals.length})</CardTitle>
            <CardDescription>تتبّع إحالات المراسلة وحالة الإنجاز</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {detail.referrals.length === 0 ? (
              <p className="text-muted-foreground text-sm">لم تُسجَّل إحالات لهذه المراسلة بعد.</p>
            ) : (
              detail.referrals.map((ref) => {
                const canCompleteThis =
                  !ref.completedAt &&
                  (ref.toUserId === currentUserId ||
                    permSet.has("archive.letter.follow") ||
                    permSet.has("archive.letter.assign"));
                return (
                  <div key={ref.id} className="border-primary/40 relative space-y-1 border-s-2 ps-3">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      <span className="font-semibold">
                        من {ref.fromUserName} ← إلى {ref.toUserName}
                      </span>
                      <span className="text-muted-foreground">
                        {formatCairoDateTime(ref.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm">{ref.note}</p>
                    {ref.dueAt && (
                      <div className="text-muted-foreground text-xs">الاستحقاق: {ref.dueAt}</div>
                    )}
                    {ref.completedAt ? (
                      <div className="text-xs text-green-700 dark:text-green-400">
                        أُنجزت في {formatCairoDateTime(ref.completedAt)}: {ref.completionNote}
                      </div>
                    ) : (
                      canCompleteThis && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            setActiveRefId(ref.id);
                            setModal("completeRef");
                          }}
                        >
                          تسجيل إنجاز الإحالة
                        </Button>
                      )
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Action Modal */}
      <Dialog open={!!modal} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {modal === "annotate" && "إضافة تأشيرة على المراسلة"}
              {modal === "refer" && "إحالة المراسلة للتنفيذ"}
              {modal === "close" && "إغلاق المراسلة"}
              {modal === "approve" && "اعتماد المراسلة الصادرة"}
              {modal === "sent" && "تسجيل إرسال الصادر"}
              {modal === "cancel" && "إلغاء المراسلة"}
              {modal === "completeRef" && "تسجيل إنجاز الإحالة"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleModalSubmit} className="space-y-4">
            {modal === "refer" && (
              <>
                <div className="grid gap-1.5">
                  <Label>المحال إليه *</Label>
                  <Select value={referToUserId} onValueChange={(v) => setReferToUserId(v ?? "")}>
                    <SelectTrigger>
                      <SelectValue>
                        {detail.activeUsers.find((u) => u.id === referToUserId)?.fullName ??
                          "اختر الموظف..."}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {detail.activeUsers.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.fullName} (@{u.username})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ref-due">موعد الاستحقاق (اختياري)</Label>
                  <Input
                    id="ref-due"
                    type="date"
                    value={referDueAt}
                    onChange={(e) => setReferDueAt(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="grid gap-1.5">
              <Label htmlFor="modal-text">
                {modal === "annotate" && "نص التأشيرة *"}
                {modal === "refer" && "تعليمات الإحالة *"}
                {modal === "close" && "ملخص الإغلاق *"}
                {modal === "approve" && "ملاحظات الاعتماد (اختياري)"}
                {modal === "sent" && "وسيلة الإرسال (مثال: تسليم باليد / بريد مسجل) *"}
                {modal === "cancel" && "سبب الإلغاء (إلزامي للتدقيق) *"}
                {modal === "completeRef" && "ملاحظة الإنجاز *"}
              </Label>
              <Textarea
                id="modal-text"
                rows={3}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                required={modal !== "approve"}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModal(null)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy || (modal === "refer" && !referToUserId)}>
                {busy ? "جاري التنفيذ..." : "تأكيد"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
