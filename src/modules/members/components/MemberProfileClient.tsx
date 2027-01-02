"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Ban,
  CheckCircle2,
  CreditCard,
  FileText,
  IdCard,
  Printer,
  RefreshCw,
  Upload,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCairoDateTime } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import {
  activateMemberWithReceiptAction,
  approveMemberAction,
  rejectMemberAction,
  renewSubscriptionAction,
  reviewMemberAction,
  suspendMemberAction,
} from "@/modules/members/actions/member-actions";
import { ACTIVITY_LABELS, MEMBER_STATUS_META } from "@/modules/members/components/status-badges";

interface ProfileProps {
  profile: {
    member: {
      id: string;
      applicationNo: string;
      memberNo: string | null;
      nationalId: string | null;
      passportNo: string | null;
      fullName: string;
      birthDate: string;
      gender: string;
      job: string | null;
      address: string;
      workplace: string | null;
      syndicateMembership: string | null;
      otherClubMembership: string | null;
      phone: string;
      homePhone: string | null;
      workPhone: string | null;
      district: string | null;
      governorate: string | null;
      supportedActivities: string[];
      favoriteHobby: string | null;
      favoriteGame: string | null;
      formerWorkingMemberNo: string | null;
      applicationDate: string;
      photoFileId: string | null;
      status: string;
      statusReason: string | null;
      version: number;
      createdById: string | null;
    };
    category: {
      id: string;
      key: string;
      nameAr: string;
      fee: string;
      durationMonths: number;
    };
    guardian: {
      name: string;
      nationalId: string;
      phone: string;
      consentAt: Date;
    } | null;
    familyMembers: { id: string; name: string; birthDate: string; relation: string }[];
    subscriptions: {
      id: string;
      startsAt: string;
      endsAt: string;
      amount: string;
      paperReceiptNo: string | null;
      status: string;
    }[];
    files: {
      id: string;
      originalName: string;
      mime: string;
      size: number;
      documentKind: string | null;
      createdAt: Date;
    }[];
    documentRequirements: {
      id: string;
      documentKind: string;
      nameAr: string;
      required: boolean;
    }[];
    approvals: {
      id: string;
      step: string;
      decision: string;
      comment: string | null;
      decidedAt: Date;
      userName: string;
    }[];
  };
  currentUserId: string;
  permissions: string[];
}

export function MemberProfileClient({ profile, currentUserId, permissions }: ProfileProps) {
  const router = useRouter();
  const permSet = new Set(permissions);
  const { member, category } = profile;

  const isCreator = member.createdById === currentUserId;
  const canUpload = permSet.has("members.member.create") || permSet.has("members.member.edit");
  const canReview = permSet.has("members.member.review") && member.status === "PENDING" && !isCreator;
  const canApprove =
    permSet.has("members.member.approve") && member.status === "REVIEWED" && !isCreator;
  const canReject =
    permSet.has("members.member.approve") &&
    (member.status === "PENDING" || member.status === "REVIEWED") &&
    !isCreator;
  const canActivate =
    permSet.has("members.member.create") && member.status === "APPROVED_AWAITING_PAYMENT";
  const canRenew =
    permSet.has("members.member.edit") &&
    (member.status === "ACTIVE" || member.status === "EXPIRED");
  const canSuspend =
    permSet.has("members.member.approve") &&
    (member.status === "ACTIVE" || member.status === "SUSPENDED");

  const [uploadingKind, setUploadingKind] = useState<string | null>(null);
  const [dialogMode, setDialogMode] = useState<
    null | "review" | "approve" | "reject" | "activate" | "renew" | "suspend"
  >(null);
  const [noteInput, setNoteInput] = useState("");
  const [busy, setBusy] = useState(false);

  const uploadedKinds = new Set(profile.files.map((f) => f.documentKind));
  const missingRequired = profile.documentRequirements.filter(
    (r) => r.required && !uploadedKinds.has(r.documentKind),
  );

  async function handleFileUpload(documentKind: string, fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    setUploadingKind(documentKind);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("entityType", "MEMBER");
      fd.append("entityId", member.id);
      fd.append("documentKind", documentKind);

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

      if (!res.ok || !json?.ok) {
        toast.error(json?.error ?? "فشل رفع الملف");
      } else {
        toast.success("تم رفع المرفق بنجاح");
        router.refresh();
      }
    } catch {
      toast.error("تعذر الاتصال بالخادم أثناء رفع الملف");
    } finally {
      setUploadingKind(null);
    }
  }

  async function handleWorkflowSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!dialogMode) return;
    setBusy(true);

    let res: { ok: boolean; error?: string } = { ok: false, error: "إجراء غير معروف" };
    if (dialogMode === "review") {
      res = await reviewMemberAction({
        memberId: member.id,
        version: member.version,
        comment: noteInput || null,
      });
    } else if (dialogMode === "approve") {
      res = await approveMemberAction({
        memberId: member.id,
        version: member.version,
        comment: noteInput || null,
      });
    } else if (dialogMode === "reject") {
      res = await rejectMemberAction({
        memberId: member.id,
        version: member.version,
        reason: noteInput,
      });
    } else if (dialogMode === "activate") {
      res = await activateMemberWithReceiptAction({
        memberId: member.id,
        version: member.version,
        paperReceiptNo: noteInput,
      });
    } else if (dialogMode === "renew") {
      res = await renewSubscriptionAction({
        memberId: member.id,
        paperReceiptNo: noteInput,
      });
    } else if (dialogMode === "suspend") {
      res = await suspendMemberAction({
        memberId: member.id,
        version: member.version,
        suspend: member.status !== "SUSPENDED",
        reason: noteInput,
      });
    }

    setBusy(false);
    if (!res.ok) {
      toast.error(res.error ?? "تعذر تنفيذ الإجراء");
      return;
    }

    toast.success("تم تنفيذ الإجراء بنجاح");
    setDialogMode(null);
    setNoteInput("");
    router.refresh();
  }

  const statusMeta = MEMBER_STATUS_META[member.status] ?? {
    label: member.status,
    variant: "outline" as const,
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
          <div className="flex items-center gap-4">
            {member.photoFileId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/files/${member.photoFileId}`}
                alt={member.fullName}
                className="size-16 rounded-lg border object-cover"
              />
            ) : (
              <div className="bg-primary/10 text-primary flex size-16 items-center justify-center rounded-lg text-xl font-bold">
                {member.fullName.charAt(0)}
              </div>
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">{member.fullName}</h2>
                <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                <Badge variant="outline">{category.nameAr}</Badge>
              </div>
              <div className="text-muted-foreground flex flex-wrap gap-3 text-xs">
                <span>رقم الطلب: {member.applicationNo}</span>
                {member.memberNo && <span>رقم العضوية: {member.memberNo}</span>}
                <span>تاريخ الطلب: {member.applicationDate}</span>
              </div>
              {member.statusReason && (
                <p className="text-destructive text-xs">السبب: {member.statusReason}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canReview && (
              <Button size="sm" onClick={() => setDialogMode("review")}>
                <CheckCircle2 className="size-4" />
                مراجعة المدير التنفيذي
              </Button>
            )}
            {canApprove && (
              <Button size="sm" onClick={() => setDialogMode("approve")}>
                <CheckCircle2 className="size-4" />
                اعتماد رئيس المجلس
              </Button>
            )}
            {canReject && (
              <Button size="sm" variant="destructive" onClick={() => setDialogMode("reject")}>
                <XCircle className="size-4" />
                رفض الطلب
              </Button>
            )}
            {canActivate && (
              <Button size="sm" onClick={() => setDialogMode("activate")}>
                <CreditCard className="size-4" />
                تفعيل برقم إيصال
              </Button>
            )}
            {canRenew && (
              <Button size="sm" variant="outline" onClick={() => setDialogMode("renew")}>
                <RefreshCw className="size-4" />
                تجديد الاشتراك
              </Button>
            )}
            {canSuspend && (
              <Button size="sm" variant="destructive" onClick={() => setDialogMode("suspend")}>
                <Ban className="size-4" />
                {member.status === "SUSPENDED" ? "إعادة تفعيل" : "إيقاف العضوية"}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              nativeButton={false}
              render={<Link href={`/members/${member.id}/print`} />}
            >
              <Printer className="size-4" />
              طباعة الاستمارة
            </Button>
            {member.memberNo && (
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={<Link href={`/members/${member.id}/card`} />}
              >
                <IdCard className="size-4" />
                كارنيه العضوية
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {missingRequired.length > 0 && member.status !== "ACTIVE" && member.status !== "REJECTED" && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
        >
          <strong>تنبيه المرفقات الإلزامية:</strong> لا يمكن اعتماد الطلب قبل رفع:{" "}
          {missingRequired.map((m) => m.nameAr).join("، ")}.
        </div>
      )}

      <Tabs defaultValue="details">
        <TabsList>
          <TabsTrigger value="details">البيانات الأساسية</TabsTrigger>
          <TabsTrigger value="files">المرفقات ({profile.files.length})</TabsTrigger>
          <TabsTrigger value="subscriptions">
            الاشتراكات ({profile.subscriptions.length})
          </TabsTrigger>
          <TabsTrigger value="family">ولي الأمر والأسرة</TabsTrigger>
          <TabsTrigger value="approvals">سجل الاعتمادات ({profile.approvals.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="details">
          <Card>
            <CardContent className="grid gap-3 pt-6 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <span className="text-muted-foreground block text-xs">الرقم القومي / الجواز</span>
                <span className="font-mono font-medium" dir="ltr">
                  {member.nationalId ?? member.passportNo ?? "—"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block text-xs">تاريخ الميلاد</span>
                <span>{member.birthDate}</span>
              </div>
              <div>
                <span className="text-muted-foreground block text-xs">النوع</span>
                <span>{member.gender === "MALE" ? "ذكر" : "أنثى"}</span>
              </div>
              <div>
                <span className="text-muted-foreground block text-xs">رقم المحمول</span>
                <span dir="ltr">{member.phone}</span>
              </div>
              <div>
                <span className="text-muted-foreground block text-xs">العنوان</span>
                <span>
                  {member.address} {member.district ? `— ${member.district}` : ""}{" "}
                  {member.governorate ? `— ${member.governorate}` : ""}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block text-xs">الوظيفة / جهة العمل</span>
                <span>
                  {member.job || "—"} {member.workplace ? `(${member.workplace})` : ""}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block text-xs">الأنشطة المدعومة</span>
                <span>
                  {member.supportedActivities.length > 0
                    ? member.supportedActivities.map((a) => ACTIVITY_LABELS[a] ?? a).join("، ")
                    : "—"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block text-xs">الهواية / اللعبة</span>
                <span>
                  {member.favoriteHobby || "—"} / {member.favoriteGame || "—"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block text-xs">فصل العضوية السابقة</span>
                <span dir="ltr">{member.formerWorkingMemberNo || "—"}</span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="files">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">قائمة المرفقات المطلوبة</CardTitle>
              <CardDescription>
                يُسمح فقط بملفات PDF وJPG وPNG بحد أقصى 4 ميجابايت على الاستضافة السحابية (تُحفظ في Supabase Storage)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {profile.documentRequirements.map((req) => {
                const uploaded = profile.files.find((f) => f.documentKind === req.documentKind);
                return (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <FileText className="text-primary size-4" />
                        <span>{req.nameAr}</span>
                        <Badge variant={req.required ? "default" : "secondary"}>
                          {req.required ? "إلزامي" : "اختياري"}
                        </Badge>
                        {uploaded ? (
                          <Badge variant="outline">تم الرفع</Badge>
                        ) : (
                          <Badge variant="destructive">غير مرفوع</Badge>
                        )}
                      </div>
                      {uploaded && (
                        <div className="text-muted-foreground text-xs">
                          {uploaded.originalName} — {(uploaded.size / 1024).toFixed(1)} KB
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {uploaded && (
                        <Button
                          size="sm"
                          variant="outline"
                          nativeButton={false}
                          render={
                            <a
                              href={`/api/files/${uploaded.id}`}
                              target="_blank"
                              rel="noreferrer"
                            />
                          }
                        >
                          عرض
                        </Button>
                      )}
                      {canUpload && (
                        <label className="cursor-pointer">
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            className="hidden"
                            disabled={uploadingKind === req.documentKind}
                            onChange={(e) => handleFileUpload(req.documentKind, e.target.files)}
                          />
                          <span className="border-input bg-background hover:bg-muted inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium">
                            <Upload className="size-3.5" />
                            {uploadingKind === req.documentKind ? "جاري الرفع..." : "رفع ملف"}
                          </span>
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="subscriptions">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">سجل الاشتراكات</CardTitle>
              <CardDescription>
                قيمة اشتراك الفئة الحالية: {formatEgp(category.fee)} لمدة {category.durationMonths}{" "}
                شهراً
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {profile.subscriptions.length === 0 ? (
                <p className="text-muted-foreground text-sm">لا توجد اشتراكات مسجلة بعد.</p>
              ) : (
                profile.subscriptions.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                  >
                    <div>
                      <div className="font-medium">
                        من {sub.startsAt} إلى {sub.endsAt}
                      </div>
                      <div className="text-muted-foreground text-xs">
                        رقم الإيصال الورقي: {sub.paperReceiptNo ?? "—"}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{formatEgp(sub.amount)}</span>
                      <Badge variant="outline">{sub.status}</Badge>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="family">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">ولي الأمر</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {profile.guardian ? (
                  <>
                    <div>
                      <strong>الاسم:</strong> {profile.guardian.name}
                    </div>
                    <div>
                      <strong>الرقم القومي:</strong>{" "}
                      <span className="font-mono" dir="ltr">
                        {profile.guardian.nationalId}
                      </span>
                    </div>
                    <div>
                      <strong>الهاتف:</strong> <span dir="ltr">{profile.guardian.phone}</span>
                    </div>
                    <div>
                      <strong>تاريخ الإقرار:</strong>{" "}
                      {formatCairoDateTime(profile.guardian.consentAt)}
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground">لا يوجد ولي أمر مسجّل.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">أفراد الأسرة التابعون</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {profile.familyMembers.length === 0 ? (
                  <p className="text-muted-foreground">لا يوجد تابعون مسجلون.</p>
                ) : (
                  profile.familyMembers.map((fm) => (
                    <div key={fm.id} className="flex items-center justify-between rounded border p-2">
                      <div>
                        <div className="font-medium">{fm.name}</div>
                        <div className="text-muted-foreground text-xs">{fm.relation}</div>
                      </div>
                      <span className="text-xs">{fm.birthDate}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="approvals">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">سجل المراجعات والاعتمادات</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {profile.approvals.length === 0 ? (
                <p className="text-muted-foreground">لم تُسجَّل قرارات بعد.</p>
              ) : (
                profile.approvals.map((a) => (
                  <div key={a.id} className="rounded-lg border p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{a.userName}</span>
                      <span className="text-muted-foreground text-xs">
                        {formatCairoDateTime(a.decidedAt)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs">
                      <Badge variant="outline">{a.step}</Badge>
                      <Badge variant={a.decision === "REJECTED" ? "destructive" : "default"}>
                        {a.decision}
                      </Badge>
                      {a.comment && <span className="text-muted-foreground">{a.comment}</span>}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Workflow Decision Dialog */}
      <Dialog open={!!dialogMode} onOpenChange={(o) => !o && setDialogMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialogMode === "review" && "تأكيد مراجعة المدير التنفيذي"}
              {dialogMode === "approve" && "تأكيد اعتماد رئيس مجلس الإدارة"}
              {dialogMode === "reject" && "رفض طلب العضوية"}
              {dialogMode === "activate" && "تفعيل العضوية وإصدار الاشتراك"}
              {dialogMode === "renew" && "تجديد الاشتراك"}
              {dialogMode === "suspend" &&
                (member.status === "SUSPENDED" ? "إعادة تفعيل العضوية" : "إيقاف العضوية")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleWorkflowSubmit} className="space-y-4">
            <div className="grid gap-1.5">
              <Label htmlFor="workflow-input">
                {dialogMode === "activate" || dialogMode === "renew"
                  ? "رقم الإيصال الورقي (مطلوب)"
                  : dialogMode === "reject" || dialogMode === "suspend"
                    ? "السبب (إلزامي للتدقيق)"
                    : "ملاحظات (اختياري)"}
              </Label>
              <Input
                id="workflow-input"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                required={
                  dialogMode === "reject" ||
                  dialogMode === "activate" ||
                  dialogMode === "renew" ||
                  dialogMode === "suspend"
                }
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogMode(null)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "جاري التنفيذ..." : "تأكيد"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
