"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftRight, FileText, Plus, Upload } from "lucide-react";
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
import {
  createDecisionAction,
  createMeetingAction,
  createTaskAction,
} from "@/modules/work/actions/work-actions";
import { uploadEntityFile } from "@/lib/upload-client";
import {
  DECISION_STATUS_LABELS,
  MEETING_STATUS_LABELS,
  TASK_STATUS_META,
} from "@/modules/work/components/work-meta";

interface MeetingItem {
  id: string;
  number: string;
  date: string;
  title: string;
  agenda: string;
  minutesFileId: string | null;
  status: string;
  decisions: {
    id: string;
    number: string;
    text: string;
    status: string;
    linkedTasks: { id: string; title: string; status: string }[];
  }[];
}

export function MeetingsClient({
  meetings,
  activeUsers,
  canManageMeetings,
  canCreateDecisions,
  canCreateTasks,
}: {
  meetings: MeetingItem[];
  activeUsers: { id: string; fullName: string }[];
  canManageMeetings: boolean;
  canCreateDecisions: boolean;
  canCreateTasks: boolean;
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

  const [meetingOpen, setMeetingOpen] = useState(false);
  const [mDate, setMDate] = useState(todayStr);
  const [mTitle, setMTitle] = useState("");
  const [mAgenda, setMAgenda] = useState("");
  const [mMinutesFile, setMMinutesFile] = useState<File | null>(null);

  const [decMeetingId, setDecMeetingId] = useState<string | null>(null);
  const [decText, setDecText] = useState("");

  const [convertDecision, setConvertDecision] = useState<{
    id: string;
    number: string;
    text: string;
  } | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskAssigneeId, setTaskAssigneeId] = useState(activeUsers[0]?.id ?? "");
  const [taskDueAt, setTaskDueAt] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleCreateMeeting(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createMeetingAction({ date: mDate, title: mTitle, agenda: mAgenda });
    if (!res.ok) {
      setBusy(false);
      toast.error(res.error);
      return;
    }

    if (mMinutesFile) {
      const up = await uploadEntityFile({
        file: mMinutesFile,
        entityType: "MEETING",
        entityId: res.data.id,
        documentKind: "MEETING_MINUTES",
      });
      if (!up.ok) {
        toast.warning(`تم تسجيل الاجتماع رقم ${res.data.number} ولكن تعذر رفع المحضر: ${up.error}`);
      } else {
        toast.success(`تم تسجيل الاجتماع رقم ${res.data.number} ورفع المحضر بنجاح`);
      }
    } else {
      toast.success(`تم تسجيل الاجتماع رقم ${res.data.number}`);
    }

    setBusy(false);
    setMeetingOpen(false);
    setMTitle("");
    setMAgenda("");
    setMMinutesFile(null);
    router.refresh();
  }

  async function handleUploadMinutes(meetingId: string, files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("entityType", "MEETING");
      fd.append("entityId", meetingId);
      fd.append("documentKind", "MEETING_MINUTES");
      const res = await fetch("/api/files/upload", { method: "POST", body: fd });
      if (res.status === 413) {
        toast.error("حجم الملف يتجاوز الحد المسموح به (4 ميجابايت على الاستضافة السحابية)");
        return;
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

      if (!res.ok || !json?.ok) toast.error(json?.error ?? "فشل رفع المحضر");
      else {
        toast.success("تم رفع محضر الاجتماع بنجاح");
        router.refresh();
      }
    } catch {
      toast.error("تعذر الاتصال بالخادم أثناء رفع المحضر");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!decMeetingId) return;
    setBusy(true);
    const res = await createDecisionAction({ meetingId: decMeetingId, text: decText });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`تم إصدار القرار رقم ${res.data.number}`);
    setDecMeetingId(null);
    setDecText("");
    router.refresh();
  }

  async function handleConvertToTask(e: React.FormEvent) {
    e.preventDefault();
    if (!convertDecision) return;
    setBusy(true);
    const res = await createTaskAction({
      title: taskTitle || `تنفيذ القرار ${convertDecision.number}`,
      description: convertDecision.text,
      decisionId: convertDecision.id,
      assigneeId: taskAssigneeId,
      dueAt: taskDueAt || null,
      priority: "URGENT",
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تحويل القرار إلى مهمة متابَعة بنجاح");
    setConvertDecision(null);
    setTaskTitle("");
    setTaskDueAt("");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {canManageMeetings && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setMeetingOpen(true)}>
            <Plus className="size-4" />
            اجتماع مجلس إدارة جديد
          </Button>
        </div>
      )}

      {meetings.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-12 text-center text-sm">
            لا توجد اجتماعات مسجلة بعد.
          </CardContent>
        </Card>
      ) : (
        meetings.map((m) => (
          <Card key={m.id}>
            <CardHeader className="flex flex-wrap flex-row items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base">{m.title}</CardTitle>
                  <Badge variant="outline" className="font-mono text-xs" dir="ltr">
                    {m.number}
                  </Badge>
                  <Badge variant="secondary">{MEETING_STATUS_LABELS[m.status]}</Badge>
                </div>
                <CardDescription>تاريخ الجلسة: {m.date}</CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {m.minutesFileId && (
                  <Button
                    size="sm"
                    variant="outline"
                    nativeButton={false}
                    render={<a href={`/api/files/${m.minutesFileId}`} target="_blank" rel="noreferrer" />}
                  >
                    <FileText className="size-4" />
                    عرض المحضر
                  </Button>
                )}
                {canManageMeetings && (
                  <label className="cursor-pointer">
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      disabled={busy}
                      onChange={(e) => handleUploadMinutes(m.id, e.target.files)}
                    />
                    <span className="border-input bg-background hover:bg-muted inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium">
                      <Upload className="size-3.5" />
                      رفع المحضر
                    </span>
                  </label>
                )}
                {canCreateDecisions && (
                  <Button size="sm" onClick={() => setDecMeetingId(m.id)}>
                    <Plus className="size-3.5" />
                    إضافة قرار
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="bg-muted/40 rounded p-2.5 text-xs">
                <strong>جدول الأعمال:</strong> {m.agenda}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold">القرارات الصادرة ({m.decisions.length}):</div>
                {m.decisions.length === 0 ? (
                  <p className="text-muted-foreground text-xs">لم تُسجَّل قرارات لهذه الجلسة بعد.</p>
                ) : (
                  m.decisions.map((d) => (
                    <div key={d.id} className="space-y-2 rounded-lg border p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-primary font-mono text-xs font-bold" dir="ltr">
                              {d.number}
                            </span>
                            <Badge variant="outline" className="text-[10px]">
                              {DECISION_STATUS_LABELS[d.status]}
                            </Badge>
                          </div>
                          <p className="text-sm">{d.text}</p>
                        </div>
                        {canCreateTasks && (
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => {
                              setConvertDecision({ id: d.id, number: d.number, text: d.text });
                              setTaskTitle(`تنفيذ القرار ${d.number}`);
                            }}
                          >
                            <ArrowLeftRight className="size-3" />
                            تحويل لمهمة
                          </Button>
                        )}
                      </div>
                      {d.linkedTasks.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 border-t pt-2 text-xs">
                          <span className="text-muted-foreground">المهام المرتبطة:</span>
                          {d.linkedTasks.map((lt) => (
                            <Link
                              key={lt.id}
                              href={`/work/tasks/${lt.id}`}
                              className="text-primary font-medium hover:underline"
                            >
                              {lt.title} ({TASK_STATUS_META[lt.status]?.label ?? lt.status})
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        ))
      )}

      {/* Create Meeting Dialog */}
      <Dialog open={meetingOpen} onOpenChange={setMeetingOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تسجيل اجتماع مجلس إدارة جديد</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateMeeting} className="space-y-3">
            <div className="grid gap-1">
              <Label htmlFor="m-date">تاريخ الاجتماع *</Label>
              <Input id="m-date" type="date" value={mDate} onChange={(e) => setMDate(e.target.value)} required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="m-title">عنوان الجلسة *</Label>
              <Input
                id="m-title"
                value={mTitle}
                onChange={(e) => setMTitle(e.target.value)}
                placeholder="الجلسة العادية رقم 1 لسنة 2027"
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="m-agenda">جدول الأعمال *</Label>
              <Textarea
                id="m-agenda"
                rows={3}
                value={mAgenda}
                onChange={(e) => setMAgenda(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="m-minutes">محضر الاجتماع (اختياري — PDF / JPG / PNG حتى 4 ميجابايت)</Label>
              <Input
                id="m-minutes"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="h-8 text-xs file:me-2 file:rounded file:border-0 file:bg-primary/10 file:px-2 file:py-0.5 file:text-xs file:font-medium file:text-primary"
                onChange={(e) => setMMinutesFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMeetingOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                حفظ
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Decision Dialog */}
      <Dialog open={!!decMeetingId} onOpenChange={(o) => !o && setDecMeetingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إصدار قرار مجلس إدارة</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateDecision} className="space-y-3">
            <div className="grid gap-1">
              <Label htmlFor="dec-text">نص القرار *</Label>
              <Textarea
                id="dec-text"
                rows={3}
                value={decText}
                onChange={(e) => setDecText(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDecMeetingId(null)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                إصدار القرار
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Convert Decision to Task Dialog */}
      <Dialog open={!!convertDecision} onOpenChange={(o) => !o && setConvertDecision(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تحويل القرار {convertDecision?.number} إلى مهمة متابَعة</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleConvertToTask} className="space-y-3">
            <div className="grid gap-1">
              <Label htmlFor="ct-title">عنوان المهمة *</Label>
              <Input
                id="ct-title"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1">
              <Label>المكلَّف بالتنفيذ *</Label>
              <Select value={taskAssigneeId} onValueChange={(v) => setTaskAssigneeId(v ?? "")}>
                <SelectTrigger>
                  <SelectValue>
                    {activeUsers.find((u) => u.id === taskAssigneeId)?.fullName ?? "اختر الموظف"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {activeUsers.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor="ct-due">موعد الاستحقاق</Label>
              <Input id="ct-due" type="date" value={taskDueAt} onChange={(e) => setTaskDueAt(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setConvertDecision(null)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                إنشاء المهمة وإشعار المكلَّف
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
