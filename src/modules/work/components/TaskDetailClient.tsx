"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Play, Send, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { formatCairoDateTime } from "@/lib/dates";
import {
  addCommentAction,
  completeTaskAction,
  returnTaskAction,
  startTaskAction,
  verifyTaskAction,
} from "@/modules/work/actions/work-actions";
import { TASK_STATUS_META } from "@/modules/work/components/work-meta";

export function TaskDetailClient({
  task,
  comments,
  currentUserId,
  permissions,
}: {
  task: {
    id: string;
    title: string;
    description: string | null;
    assigneeId: string;
    assigneeName: string;
    createdById: string | null;
    decisionNumber: string | null;
    decisionText: string | null;
    dueAt: string | null;
    status: string;
    returnComment: string | null;
    version: number;
    isOverdue: boolean;
  };
  comments: { id: string; text: string; createdAt: Date; userName: string }[];
  currentUserId: string;
  permissions: string[];
}) {
  const router = useRouter();
  const permSet = new Set(permissions);
  const [commentText, setCommentText] = useState("");
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnComment, setReturnComment] = useState("");
  const [busy, setBusy] = useState(false);

  const isAssignee = task.assigneeId === currentUserId || permSet.has("work.task.assign");
  const canVerify = task.createdById === currentUserId || permSet.has("work.task.follow");

  async function runTransition(fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error ?? "تعذر التنفيذ");
      return;
    }
    toast.success(msg);
    router.refresh();
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentText.trim()) return;
    setBusy(true);
    const res = await addCommentAction({
      entityType: "TASK",
      entityId: task.id,
      text: commentText,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setCommentText("");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">{task.title}</h2>
                <Badge variant={TASK_STATUS_META[task.status]?.variant ?? "outline"}>
                  {TASK_STATUS_META[task.status]?.label ?? task.status}
                </Badge>
                {task.isOverdue && <Badge variant="destructive">متأخرة</Badge>}
              </div>
              <div className="text-muted-foreground text-xs">
                المكلَّف: <strong>{task.assigneeName}</strong>
                {task.dueAt ? ` | الاستحقاق: ${task.dueAt}` : ""}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {isAssignee && task.status === "NEW" && (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    runTransition(
                      () => startTaskAction({ taskId: task.id, version: task.version }),
                      "تم بدء التنفيذ",
                    )
                  }
                >
                  <Play className="size-4" />
                  بدء التنفيذ
                </Button>
              )}
              {isAssignee && task.status === "IN_PROGRESS" && (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    runTransition(
                      () => completeTaskAction({ taskId: task.id, version: task.version }),
                      "تم تسجيل إنجاز المهمة",
                    )
                  }
                >
                  <CheckCircle2 className="size-4" />
                  تسجيل الإنجاز
                </Button>
              )}
              {canVerify && task.status === "DONE" && (
                <>
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      runTransition(
                        () => verifyTaskAction({ taskId: task.id, version: task.version }),
                        "تم التحقق واعتماد المهمة",
                      )
                    }
                  >
                    <CheckCircle2 className="size-4" />
                    تحقق واعتماد
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => setReturnOpen(true)}>
                    <Undo2 className="size-4" />
                    إرجاع بملاحظة
                  </Button>
                </>
              )}
            </div>
          </div>

          {task.description && <p className="bg-muted/40 rounded p-3 text-sm">{task.description}</p>}

          {task.decisionNumber && (
            <div className="border-primary/30 bg-primary/5 rounded border p-3 text-xs">
              <strong className="text-primary">مرتبطة بالقرار رقم {task.decisionNumber}:</strong>{" "}
              {task.decisionText}
            </div>
          )}

          {task.returnComment && (
            <div className="border-destructive/30 bg-destructive/5 text-destructive rounded border p-3 text-xs">
              <strong>ملاحظة الإرجاع:</strong> {task.returnComment}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">التعليقات والمتابعة ({comments.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            {comments.length === 0 ? (
              <p className="text-muted-foreground text-sm">لا توجد تعليقات بعد.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="rounded-lg border p-3 text-sm">
                  <div className="flex items-center justify-between text-xs">
                    <strong>{c.userName}</strong>
                    <span className="text-muted-foreground">{formatCairoDateTime(c.createdAt)}</span>
                  </div>
                  <p className="mt-1">{c.text}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddComment} className="flex gap-2">
            <Textarea
              rows={2}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="أضف تعليقاً أو تحديثاً..."
            />
            <Button type="submit" disabled={busy || !commentText.trim()}>
              <Send className="size-4" />
            </Button>
          </form>
        </CardContent>
      </Card>

      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إرجاع المهمة للمكلَّف</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await runTransition(
                () =>
                  returnTaskAction({
                    taskId: task.id,
                    version: task.version,
                    comment: returnComment,
                  }),
                "تم إرجاع المهمة مع الملاحظة",
              );
              setReturnOpen(false);
              setReturnComment("");
            }}
            className="space-y-3"
          >
            <div className="grid gap-1">
              <Label htmlFor="ret-task-note">الملاحظة *</Label>
              <Input
                id="ret-task-note"
                value={returnComment}
                onChange={(e) => setReturnComment(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReturnOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" variant="destructive" disabled={busy}>
                إرجاع
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
