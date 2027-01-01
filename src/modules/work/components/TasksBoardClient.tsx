"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LayoutGrid, List, Plus } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PRIORITY_LABELS } from "@/modules/archive/components/archive-meta";
import { createTaskAction } from "@/modules/work/actions/work-actions";
import { TASK_STATUS_META } from "@/modules/work/components/work-meta";

interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  assigneeId: string;
  assigneeName: string;
  decisionNumber: string | null;
  dueAt: string | null;
  priority: string;
  status: string;
  isOverdue: boolean;
}

const COLUMNS = ["NEW", "IN_PROGRESS", "DONE", "VERIFIED"] as const;

export function TasksBoardClient({
  items,
  activeUsers,
  currentUserId,
  canCreate,
}: {
  items: TaskItem[];
  activeUsers: { id: string; fullName: string }[];
  currentUserId: string;
  canCreate: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState<"board" | "list">("board");
  const [onlyMine, setOnlyMine] = useState(false);

  const [openCreate, setOpenCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState(activeUsers[0]?.id ?? "");
  const [dueAt, setDueAt] = useState("");
  const [priority, setPriority] = useState<"NORMAL" | "URGENT" | "IMMEDIATE">("NORMAL");
  const [busy, setBusy] = useState(false);

  const visible = onlyMine ? items.filter((t) => t.assigneeId === currentUserId) : items;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createTaskAction({
      title,
      description: description || null,
      assigneeId,
      dueAt: dueAt || null,
      priority,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم إنشاء المهمة وإرسال إشعار للمكلَّف");
    setOpenCreate(false);
    setTitle("");
    setDescription("");
    setDueAt("");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={view === "board" ? "default" : "outline"}
            onClick={() => setView("board")}
          >
            <LayoutGrid className="size-4" />
            لوحة المهام
          </Button>
          <Button
            size="sm"
            variant={view === "list" ? "default" : "outline"}
            onClick={() => setView("list")}
          >
            <List className="size-4" />
            قائمة
          </Button>
          <Button
            size="sm"
            variant={onlyMine ? "default" : "outline"}
            onClick={() => setOnlyMine((v) => !v)}
          >
            مهامي فقط
          </Button>
        </div>

        {canCreate && (
          <Button size="sm" onClick={() => setOpenCreate(true)}>
            <Plus className="size-4" />
            مهمة جديدة
          </Button>
        )}
      </div>

      {view === "board" ? (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {COLUMNS.map((col) => {
            const colTasks = visible.filter((t) => t.status === col);
            return (
              <div key={col} className="bg-muted/30 flex flex-col gap-2 rounded-lg border p-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{TASK_STATUS_META[col].label}</span>
                  <Badge variant="secondary">{colTasks.length}</Badge>
                </div>
                {colTasks.length === 0 ? (
                  <p className="text-muted-foreground py-6 text-center text-xs">لا توجد مهام</p>
                ) : (
                  colTasks.map((t) => (
                    <Link key={t.id} href={`/work/tasks/${t.id}`}>
                      <Card className="hover:border-primary transition">
                        <CardContent className="space-y-1.5 p-3 text-xs">
                          <div className="font-semibold leading-snug">{t.title}</div>
                          <div className="text-muted-foreground">المكلَّف: {t.assigneeName}</div>
                          <div className="flex flex-wrap gap-1 pt-1">
                            <Badge variant="outline" className="text-[10px]">
                              {PRIORITY_LABELS[t.priority]}
                            </Badge>
                            {t.decisionNumber && (
                              <Badge variant="secondary" className="font-mono text-[10px]">
                                {t.decisionNumber}
                              </Badge>
                            )}
                            {t.isOverdue && (
                              <Badge variant="destructive" className="text-[10px]">
                                متأخرة
                              </Badge>
                            )}
                          </div>
                          {t.dueAt && (
                            <div className="text-muted-foreground text-[10px]">
                              الاستحقاق: {t.dueAt}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </Link>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">قائمة المهام ({visible.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {visible.length === 0 ? (
              <p className="text-muted-foreground text-sm">لا توجد مهام.</p>
            ) : (
              visible.map((t) => (
                <Link
                  key={t.id}
                  href={`/work/tasks/${t.id}`}
                  className="hover:bg-muted/50 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm transition"
                >
                  <div>
                    <div className="font-semibold">{t.title}</div>
                    <div className="text-muted-foreground text-xs">
                      المكلَّف: {t.assigneeName} {t.dueAt ? `| الاستحقاق: ${t.dueAt}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={TASK_STATUS_META[t.status]?.variant ?? "outline"}>
                      {TASK_STATUS_META[t.status]?.label ?? t.status}
                    </Badge>
                    {t.isOverdue && <Badge variant="destructive">متأخرة</Badge>}
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إنشاء مهمة جديدة</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-1">
              <Label htmlFor="t-title">عنوان المهمة *</Label>
              <Input id="t-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="t-desc">التفاصيل</Label>
              <Textarea
                id="t-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="grid gap-1">
              <Label>المكلَّف بالتنفيذ *</Label>
              <Select value={assigneeId} onValueChange={(v) => setAssigneeId(v ?? "")}>
                <SelectTrigger>
                  <SelectValue>
                    {activeUsers.find((u) => u.id === assigneeId)?.fullName ?? "اختر الموظف"}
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
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1">
                <Label htmlFor="t-due">تاريخ الاستحقاق</Label>
                <Input id="t-due" type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
              </div>
              <div className="grid gap-1">
                <Label>الأولوية</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => setPriority((v as typeof priority) ?? "NORMAL")}
                >
                  <SelectTrigger>
                    <SelectValue>{PRIORITY_LABELS[priority]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(PRIORITY_LABELS).map(([k, l]) => (
                      <SelectItem key={k} value={k}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                إنشاء المهمة
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
