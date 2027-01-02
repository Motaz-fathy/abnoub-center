"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  createCorrespondenceAction,
  createPartyAction,
} from "@/modules/archive/actions/archive-actions";
import { uploadEntityFile } from "@/lib/upload-client";
import {
  PARTY_TYPE_LABELS,
  PRIORITY_LABELS,
} from "@/modules/archive/components/archive-meta";

interface PartyOption {
  id: string;
  name: string;
}

interface IncomingOption {
  id: string;
  number: string;
  subject: string;
}

export function NewCorrespondenceClient({
  initialParties,
  incomingList,
  initialReplyToId,
}: {
  initialParties: PartyOption[];
  incomingList: IncomingOption[];
  initialReplyToId?: string;
}) {
  const router = useRouter();
  const todayStr = useMemo(
    () =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Cairo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()),
    [],
  );

  const [parties, setParties] = useState(initialParties);
  const [direction, setDirection] = useState<"INCOMING" | "OUTGOING">(
    initialReplyToId ? "OUTGOING" : "INCOMING",
  );
  const [partyId, setPartyId] = useState(initialParties[0]?.id ?? "");
  const [externalRef, setExternalRef] = useState("");
  const [subject, setSubject] = useState("");
  const [summary, setSummary] = useState("");
  const [docDate, setDocDate] = useState(todayStr);
  const [priority, setPriority] = useState<"NORMAL" | "URGENT" | "IMMEDIATE">(
    "NORMAL",
  );
  const [confidentiality, setConfidentiality] = useState<
    "NORMAL" | "CONFIDENTIAL"
  >("NORMAL");
  const [dueAt, setDueAt] = useState("");
  const [replyToId, setReplyToId] = useState(initialReplyToId ?? "");
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Quick-add party dialog
  const [partyDialogOpen, setPartyDialogOpen] = useState(false);
  const [newPartyName, setNewPartyName] = useState("");
  const [newPartyType, setNewPartyType] = useState<
    | "MINISTRY"
    | "DIRECTORATE"
    | "GOVERNMENT"
    | "CLUB_CENTER"
    | "SUPPLIER"
    | "INDIVIDUAL"
    | "OTHER"
  >("GOVERNMENT");
  const [newPartyPhone, setNewPartyPhone] = useState("");
  const [newPartyAddress, setNewPartyAddress] = useState("");

  async function handleQuickCreateParty(e: React.FormEvent) {
    e.preventDefault();
    const res = await createPartyAction({
      name: newPartyName,
      type: newPartyType,
      phone: newPartyPhone || null,
      address: newPartyAddress || null,
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setParties((prev) => [...prev, { id: res.data.id, name: res.data.name }]);
    setPartyId(res.data.id);
    setPartyDialogOpen(false);
    setNewPartyName("");
    setNewPartyPhone("");
    setNewPartyAddress("");
    toast.success("تمت إضافة الجهة بنجاح");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await createCorrespondenceAction({
      direction,
      externalRef: externalRef || null,
      partyId,
      subject,
      summary: summary || null,
      docDate,
      priority,
      confidentiality,
      dueAt: dueAt || null,
      replyToId: direction === "OUTGOING" && replyToId ? replyToId : null,
    });
    if (!res.ok) {
      setSubmitting(false);
      toast.error(res.error);
      return;
    }

    let uploadedCount = 0;
    let failedCount = 0;
    for (const file of attachedFiles) {
      const up = await uploadEntityFile({
        file,
        entityType: "CORRESPONDENCE",
        entityId: res.data.id,
        documentKind: "LETTER_PAGE",
      });
      if (up.ok) uploadedCount++;
      else failedCount++;
    }

    setSubmitting(false);

    if (failedCount > 0) {
      toast.warning(
        `تم قيد المراسلة رقم ${res.data.number} (رُفع ${uploadedCount} ملف وتعذر رفع ${failedCount})`,
      );
    } else if (uploadedCount > 0) {
      toast.success(
        `تم قيد المراسلة رقم ${res.data.number} ورفع ${uploadedCount} مرفق بنجاح`,
      );
    } else {
      toast.success(`تم قيد المراسلة برقم ${res.data.number}`);
    }
    router.push(`/archive/${res.data.id}`);
    router.refresh();
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">بيانات المراسلة الجديدة</CardTitle>
          <CardDescription>
            يمكنك إرفاق صور صفحات الخطاب والمستندات مباشرة أثناء القيد (PDF /
            JPG / PNG — حتى 4 ميجابايت للملف)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label>نوع السجل *</Label>
              <Select
                value={direction}
                onValueChange={(v) =>
                  setDirection((v as "INCOMING" | "OUTGOING") ?? "INCOMING")
                }
              >
                <SelectTrigger>
                  <SelectValue>
                    {direction === "INCOMING"
                      ? "وارد (INCOMING)"
                      : "صادر (OUTGOING)"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="INCOMING">وارد (INCOMING)</SelectItem>
                  <SelectItem value="OUTGOING">صادر (OUTGOING)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="doc-date">تاريخ الخطاب *</Label>
              <Input
                id="doc-date"
                type="date"
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-1.5 sm:col-span-2">
              <div className="flex items-center justify-between">
                <Label>
                  {direction === "INCOMING"
                    ? "الجهة الوارد منها *"
                    : "الجهة المرسَل إليها *"}
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPartyDialogOpen(true)}
                >
                  <Plus className="size-3.5" />
                  جهة جديدة
                </Button>
              </div>
              <Select
                value={partyId}
                onValueChange={(v) => setPartyId(v ?? "")}
              >
                <SelectTrigger>
                  <SelectValue>
                    {parties.find((p) => p.id === partyId)?.name ??
                      "اختر الجهة..."}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {parties.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="subject">موضوع المراسلة *</Label>
              <Input
                id="subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="مثال: اعتماد خطة النشاط الرياضي للربع الأول"
                required
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="external-ref">
                الرقم الإشاري للجهة (اختياري)
              </Label>
              <Input
                id="external-ref"
                dir="ltr"
                value={externalRef}
                onChange={(e) => setExternalRef(e.target.value)}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="due-at">
                تاريخ الاستحقاق / المتابعة (اختياري)
              </Label>
              <Input
                id="due-at"
                type="date"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </div>

            <div className="grid gap-1.5">
              <Label>الأولوية</Label>
              <Select
                value={priority}
                onValueChange={(v) =>
                  setPriority(
                    (v as "NORMAL" | "URGENT" | "IMMEDIATE") ?? "NORMAL",
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue>{PRIORITY_LABELS[priority]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <Label>درجة السرية</Label>
              <Select
                value={confidentiality}
                onValueChange={(v) =>
                  setConfidentiality(
                    (v as "NORMAL" | "CONFIDENTIAL") ?? "NORMAL",
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue>
                    {confidentiality === "CONFIDENTIAL" ? "سري" : "عادي"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NORMAL">عادي</SelectItem>
                  <SelectItem value="CONFIDENTIAL">سري</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {direction === "OUTGOING" && (
              <div className="grid gap-1.5 sm:col-span-2">
                <Label>رداً على مراسلة واردة (اختياري)</Label>
                <Select
                  value={replyToId || "NONE"}
                  onValueChange={(v) =>
                    setReplyToId(v === "NONE" ? "" : (v ?? ""))
                  }
                >
                  <SelectTrigger>
                    <SelectValue>
                      {replyToId
                        ? (() => {
                            const found = incomingList.find(
                              (i) => i.id === replyToId,
                            );
                            return found
                              ? `${found.number} — ${found.subject}`
                              : "مراسلة مرتبطة";
                          })()
                        : "بدون ربط"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">بدون ربط</SelectItem>
                    {incomingList.map((inc) => (
                      <SelectItem key={inc.id} value={inc.id}>
                        {inc.number} — {inc.subject}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="summary">ملخص أو ملاحظات (اختياري)</Label>
              <Textarea
                id="summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </div>

            <div className="grid gap-2 rounded-lg border border-border/80 bg-muted/20 p-3 sm:col-span-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Upload className="size-3.5 text-primary" />
                <Label htmlFor="letter-files" className="text-xs font-semibold">
                  مرفقات وصفحات الخطاب المصوّرة (اختياري — متعدد الملفات)
                </Label>
              </div>
              <Input
                id="letter-files"
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png"
                className="h-8 text-xs file:me-2 file:rounded file:border-0 file:bg-primary/10 file:px-2 file:py-0.5 file:text-xs file:font-medium file:text-primary"
                onChange={(e) => {
                  const list = Array.from(e.target.files ?? []);
                  if (list.length > 0) {
                    setAttachedFiles((prev) => [...prev, ...list]);
                  }
                  e.target.value = "";
                }}
              />
              {attachedFiles.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {attachedFiles.map((f, idx) => (
                    <span
                      key={`${f.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-[11px]"
                    >
                      <span className="max-w-[180px] truncate">{f.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAttachedFiles((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="text-muted-foreground hover:text-destructive"
                        aria-label="إزالة الملف"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push("/archive")}
              >
                إلغاء
              </Button>
              <Button type="submit" disabled={submitting || !partyId}>
                {submitting ? "جاري القيد..." : "حفظ وقيد المراسلة"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Dialog open={partyDialogOpen} onOpenChange={setPartyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إضافة جهة خارجية جديدة</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleQuickCreateParty} className="space-y-3">
            <div className="grid gap-1.5">
              <Label htmlFor="qp-name">اسم الجهة *</Label>
              <Input
                id="qp-name"
                value={newPartyName}
                onChange={(e) => setNewPartyName(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label>التصنيف</Label>
              <Select
                value={newPartyType}
                onValueChange={(v) =>
                  setNewPartyType((v as typeof newPartyType) ?? "GOVERNMENT")
                }
              >
                <SelectTrigger>
                  <SelectValue>{PARTY_TYPE_LABELS[newPartyType]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PARTY_TYPE_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="qp-phone">الهاتف</Label>
              <Input
                id="qp-phone"
                dir="ltr"
                value={newPartyPhone}
                onChange={(e) => setNewPartyPhone(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="qp-address">العنوان</Label>
              <Input
                id="qp-address"
                value={newPartyAddress}
                onChange={(e) => setNewPartyAddress(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPartyDialogOpen(false)}
              >
                إلغاء
              </Button>
              <Button type="submit">حفظ الجهة</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
