"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { calculateAgeYears, parseEgyptianNationalId } from "@/lib/egyptian-id";
import { formatEgp } from "@/lib/money";
import { createMemberAction } from "@/modules/members/actions/member-actions";
import { uploadEntityFile } from "@/lib/upload-client";
import { ACTIVITY_LABELS } from "@/modules/members/components/status-badges";

export interface CategoryOption {
  id: string;
  key: string;
  nameAr: string;
  fee: string;
  durationMonths: number;
  minAge: number;
  maxAge: number | null;
}

interface FamilyRow {
  name: string;
  birthDate: string;
  relation: string;
}

export function MemberWizard({ categories }: { categories: CategoryOption[] }) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [submitting, setSubmitting] = useState(false);

  // Step 1
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [isEgyptian, setIsEgyptian] = useState(true);
  const [nationalId, setNationalId] = useState("");
  const [passportNo, setPassportNo] = useState("");
  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [gender, setGender] = useState<"MALE" | "FEMALE">("MALE");
  const [idMessage, setIdMessage] = useState<string | null>(null);

  // Step 2
  const [phone, setPhone] = useState("");
  const [homePhone, setHomePhone] = useState("");
  const [workPhone, setWorkPhone] = useState("");
  const [address, setAddress] = useState("");
  const [district, setDistrict] = useState("أبنوب");
  const [governorate, setGovernorate] = useState("أسيوط");
  const [job, setJob] = useState("");
  const [workplace, setWorkplace] = useState("");
  const [syndicateMembership, setSyndicateMembership] = useState("");
  const [otherClubMembership, setOtherClubMembership] = useState("");
  const [supportedActivities, setSupportedActivities] = useState<("sports" | "social" | "cultural")[]>([]);
  const [favoriteHobby, setFavoriteHobby] = useState("");
  const [favoriteGame, setFavoriteGame] = useState("");
  const [formerWorkingMemberNo, setFormerWorkingMemberNo] = useState("");

  // Step 3: Guardian & Family
  const [guardianName, setGuardianName] = useState("");
  const [guardianNationalId, setGuardianNationalId] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [familyRows, setFamilyRows] = useState<FamilyRow[]>([]);

  // Step 4: Attachments & Declaration
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<Record<string, File | null>>({});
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

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const age = birthDate ? calculateAgeYears(birthDate) : null;
  const requiresGuardian = age !== null && age >= 0 && age < 18;
  const isWorking = selectedCategory?.key === "WORKING";

  function handleNationalIdChange(val: string) {
    const cleaned = val.replace(/\D/g, "").slice(0, 14);
    setNationalId(cleaned);
    if (cleaned.length === 14) {
      const parsed = parseEgyptianNationalId(cleaned);
      if (parsed.ok) {
        setBirthDate(parsed.data.birthDate);
        setGender(parsed.data.gender);
        setIdMessage(
          `تاريخ الميلاد: ${parsed.data.birthDate} — السن: ${parsed.data.ageYears} سنة — النوع: ${
            parsed.data.gender === "MALE" ? "ذكر" : "أنثى"
          }`,
        );
      } else {
        setIdMessage(parsed.error);
      }
    } else {
      setIdMessage(null);
    }
  }

  async function handleSubmit() {
    setSubmitting(true);
    const res = await createMemberAction({
      categoryId,
      isEgyptian,
      nationalId: isEgyptian ? nationalId : null,
      passportNo: isEgyptian ? null : passportNo,
      fullName,
      birthDate,
      gender,
      phone,
      homePhone: homePhone || null,
      workPhone: workPhone || null,
      address,
      district: district || null,
      governorate: governorate || null,
      job: job || null,
      workplace: workplace || null,
      syndicateMembership: syndicateMembership || null,
      otherClubMembership: otherClubMembership || null,
      supportedActivities,
      favoriteHobby: favoriteHobby || null,
      favoriteGame: favoriteGame || null,
      formerWorkingMemberNo: formerWorkingMemberNo || null,
      declarationAccepted: declarationAccepted ? true : (false as unknown as true),
      applicationDate: todayStr,
      guardian: requiresGuardian
        ? {
            name: guardianName,
            nationalId: guardianNationalId,
            phone: guardianPhone,
          }
        : null,
      familyMembers: isWorking
        ? familyRows.filter((f) => f.name.trim() && f.birthDate && f.relation.trim())
        : [],
    });
    if (!res.ok) {
      setSubmitting(false);
      toast.error(res.error);
      return;
    }

    // Upload any selected attachments directly to storage (Supabase Storage on cloud)
    const filesToUpload = Object.entries(pendingFiles).filter(
      (entry): entry is [string, File] => entry[1] instanceof File,
    );
    let uploadedCount = 0;
    const failedUploads: string[] = [];
    for (const [docKind, file] of filesToUpload) {
      const up = await uploadEntityFile({
        file,
        entityType: "MEMBER",
        entityId: res.data.id,
        documentKind: docKind,
      });
      if (up.ok) uploadedCount++;
      else failedUploads.push(`${file.name}: ${up.error}`);
    }

    setSubmitting(false);

    if (failedUploads.length > 0) {
      toast.warning(
        `تم تسجيل الطلب رقم ${res.data.applicationNo} (رُفع ${uploadedCount} مرفق وتعذر رفع ${failedUploads.length})`,
      );
    } else if (uploadedCount > 0) {
      toast.success(
        `تم تسجيل طلب العضوية رقم ${res.data.applicationNo} ورفع ${uploadedCount} مرفق بنجاح`,
      );
    } else {
      toast.success(`تم تسجيل طلب العضوية رقم ${res.data.applicationNo} بنجاح`);
    }
    router.push(`/members/${res.data.id}`);
    router.refresh();
  }

  const stepsMeta = [
    { num: 1 as const, label: "1. الهوية والبيانات الأساسية" },
    { num: 2 as const, label: "2. الاتصال والعمل والأنشطة" },
    { num: 3 as const, label: "3. ولي الأمر / الأسرة" },
    { num: 4 as const, label: "4. المرفقات والإقرار والحفظ" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-4">
        {stepsMeta.map((s) => (
          <button
            key={s.num}
            type="button"
            onClick={() => setStep(s.num)}
            className={`rounded-lg border px-3 py-2 text-start text-xs font-medium transition ${
              step === s.num
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card hover:bg-muted"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {step === 1 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">البيانات الأساسية والهوية</CardTitle>
            <CardDescription>
              يُستخرج تاريخ الميلاد والنوع تلقائياً عند إدخال الرقم القومي المكون من 14 رقماً
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label>نوع العضوية</Label>
              <Select value={categoryId} onValueChange={(v) => setCategoryId(v ?? "")}>
                <SelectTrigger>
                  <SelectValue>
                    {selectedCategory
                      ? `${selectedCategory.nameAr} — ${formatEgp(selectedCategory.fee)}`
                      : "اختر نوع العضوية"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nameAr} — {formatEgp(c.fee)} ({c.durationMonths} شهراً، السن من {c.minAge}
                      {c.maxAge ? ` إلى ${c.maxAge}` : "+"} سنة)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2 sm:col-span-2">
              <Checkbox
                id="is-egyptian"
                checked={isEgyptian}
                onCheckedChange={(v) => setIsEgyptian(Boolean(v))}
              />
              <Label htmlFor="is-egyptian">مصري الجنسية (إدخال الرقم القومي)</Label>
            </div>

            {isEgyptian ? (
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="national-id">الرقم القومي (14 رقماً) *</Label>
                <Input
                  id="national-id"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={14}
                  value={nationalId}
                  onChange={(e) => handleNationalIdChange(e.target.value)}
                  placeholder="31205152500112"
                />
                {idMessage && (
                  <p className="text-muted-foreground text-xs font-medium">{idMessage}</p>
                )}
              </div>
            ) : (
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="passport-no">رقم جواز السفر *</Label>
                <Input
                  id="passport-no"
                  dir="ltr"
                  value={passportNo}
                  onChange={(e) => setPassportNo(e.target.value)}
                />
              </div>
            )}

            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="full-name">الاسم الرباعي كاملاً *</Label>
              <Input
                id="full-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثال: أحمد محمد محمود علي"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="birth-date">تاريخ الميلاد *</Label>
              <Input
                id="birth-date"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                readOnly={isEgyptian && nationalId.length === 14}
              />
            </div>

            <div className="grid gap-1.5">
              <Label>النوع *</Label>
              <Select
                value={gender}
                onValueChange={(v) => setGender((v as "MALE" | "FEMALE") ?? "MALE")}
              >
                <SelectTrigger>
                  <SelectValue>{gender === "MALE" ? "ذكر" : "أنثى"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MALE">ذكر</SelectItem>
                  <SelectItem value="FEMALE">أنثى</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">بيانات الاتصال والعمل والأنشطة</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="phone">رقم المحمول *</Label>
              <Input
                id="phone"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01012345678"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="home-phone">هاتف المنزل</Label>
              <Input
                id="home-phone"
                dir="ltr"
                value={homePhone}
                onChange={(e) => setHomePhone(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="address">العنوان بالتفصيل *</Label>
              <Input
                id="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="شارع / منطقة / مدينة أبنوب"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="district">القسم / المركز</Label>
              <Input
                id="district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="governorate">المحافظة</Label>
              <Input
                id="governorate"
                value={governorate}
                onChange={(e) => setGovernorate(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="job">الوظيفة / المؤهل</Label>
              <Input id="job" value={job} onChange={(e) => setJob(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="workplace">جهة العمل / الدراسة</Label>
              <Input
                id="workplace"
                value={workplace}
                onChange={(e) => setWorkplace(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="work-phone">هاتف العمل</Label>
              <Input
                id="work-phone"
                dir="ltr"
                value={workPhone}
                onChange={(e) => setWorkPhone(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="syndicate">عضوية النقابة</Label>
              <Input
                id="syndicate"
                value={syndicateMembership}
                onChange={(e) => setSyndicateMembership(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="other-club">عضوية نادٍ أو مركز آخر</Label>
              <Input
                id="other-club"
                value={otherClubMembership}
                onChange={(e) => setOtherClubMembership(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="former-no">رقم العضوية العاملة السابقة (في حالة فصل العضوية)</Label>
              <Input
                id="former-no"
                dir="ltr"
                value={formerWorkingMemberNo}
                onChange={(e) => setFormerWorkingMemberNo(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="hobby">الهواية المفضلة</Label>
              <Input
                id="hobby"
                value={favoriteHobby}
                onChange={(e) => setFavoriteHobby(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="game">اللعبة المفضلة</Label>
              <Input
                id="game"
                value={favoriteGame}
                onChange={(e) => setFavoriteGame(e.target.value)}
              />
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label>الأنشطة التي يمكن للمتقدم المشاركة فيها ودعمها</Label>
              <div className="flex flex-wrap gap-4">
                {(["sports", "social", "cultural"] as const).map((act) => {
                  const checked = supportedActivities.includes(act);
                  return (
                    <label key={act} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(val) =>
                          setSupportedActivities((prev) =>
                            val ? [...prev, act] : prev.filter((a) => a !== act),
                          )
                        }
                      />
                      <span>{ACTIVITY_LABELS[act]}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <div className="space-y-4">
          {requiresGuardian ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">بيانات ولي الأمر وإقرار الموافقة (إلزامي لمن هم دون 18 عاماً)</CardTitle>
                <CardDescription>
                  الرقم القومي لولي الأمر مطلوب حتى في حال عدم رفع صورة البطاقة
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label htmlFor="guardian-name">اسم ولي الأمر *</Label>
                  <Input
                    id="guardian-name"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="guardian-nid">الرقم القومي لولي الأمر (14 رقماً) *</Label>
                  <Input
                    id="guardian-nid"
                    dir="ltr"
                    maxLength={14}
                    value={guardianNationalId}
                    onChange={(e) =>
                      setGuardianNationalId(e.target.value.replace(/\D/g, "").slice(0, 14))
                    }
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="guardian-phone">رقم هاتف ولي الأمر *</Label>
                  <Input
                    id="guardian-phone"
                    dir="ltr"
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                  />
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">ولي الأمر</CardTitle>
                <CardDescription>
                  المتقدم بالغ (18 سنة فأكثر) ولا يشترط تسجيل ولي أمر.
                </CardDescription>
              </CardHeader>
            </Card>
          )}

          {isWorking && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">أفراد الأسرة التابعون (للعضوية العاملة)</CardTitle>
                  <CardDescription>يمكن إضافة أي عدد من التابعين (الزوج/الزوجة والأبناء)</CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setFamilyRows((prev) => [...prev, { name: "", birthDate: "", relation: "" }])
                  }
                >
                  <Plus className="size-4" />
                  إضافة تابع
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {familyRows.length === 0 ? (
                  <p className="text-muted-foreground text-sm">لم يتم إضافة أفراد أسرة بعد.</p>
                ) : (
                  familyRows.map((row, idx) => (
                    <div key={idx} className="grid items-end gap-2 rounded-lg border p-3 sm:grid-cols-4">
                      <div className="grid gap-1">
                        <Label className="text-xs">الاسم</Label>
                        <Input
                          value={row.name}
                          onChange={(e) =>
                            setFamilyRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)),
                            )
                          }
                        />
                      </div>
                      <div className="grid gap-1">
                        <Label className="text-xs">تاريخ الميلاد</Label>
                        <Input
                          type="date"
                          value={row.birthDate}
                          onChange={(e) =>
                            setFamilyRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, birthDate: e.target.value } : r,
                              ),
                            )
                          }
                        />
                      </div>
                      <div className="grid gap-1">
                        <Label className="text-xs">صلة القرابة</Label>
                        <Input
                          value={row.relation}
                          placeholder="ابن / ابنة / زوجة"
                          onChange={(e) =>
                            setFamilyRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, relation: e.target.value } : r,
                              ),
                            )
                          }
                        />
                      </div>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setFamilyRows((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="size-4" />
                        حذف
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {step === 4 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">المرفقات الرسمية والمراجعة النهائية والإقرار</CardTitle>
            <CardDescription>
              يمكنك رفع الصورة الشخصية والمستندات الآن مباشرة (PDF / JPG / PNG — حتى 4 ميجابايت للملف) أو استكمالها لاحقاً من ملف العضو
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2.5 rounded-lg border border-border/80 bg-muted/20 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Upload className="size-3.5 text-primary" />
                <span>المرفقات والصور الرسمية (تُحفظ تلقائياً في Supabase Storage)</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { kind: "PERSONAL_PHOTO", label: "الصورة الشخصية (JPG / PNG)", accept: ".jpg,.jpeg,.png" },
                  { kind: "NATIONAL_ID_CARD", label: "صورة بطاقة الرقم القومي", accept: ".pdf,.jpg,.jpeg,.png" },
                  { kind: "BIRTH_CERTIFICATE", label: "شهادة الميلاد", accept: ".pdf,.jpg,.jpeg,.png" },
                  ...(requiresGuardian
                    ? [{ kind: "GUARDIAN_ID_CARD", label: "صورة بطاقة ولي الأمر", accept: ".pdf,.jpg,.jpeg,.png" }]
                    : []),
                ].map((slot) => {
                  const chosen = pendingFiles[slot.kind];
                  return (
                    <div key={slot.kind} className="grid gap-1 rounded-md border bg-card p-2.5">
                      <Label htmlFor={`upload-${slot.kind}`} className="text-xs font-medium">
                        {slot.label}
                      </Label>
                      <Input
                        id={`upload-${slot.kind}`}
                        type="file"
                        accept={slot.accept}
                        className="h-8 text-xs file:me-2 file:rounded file:border-0 file:bg-primary/10 file:px-2 file:py-0.5 file:text-xs file:font-medium file:text-primary"
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          setPendingFiles((prev) => ({ ...prev, [slot.kind]: f }));
                        }}
                      />
                      {chosen && (
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="truncate">{chosen.name}</span>
                          <button
                            type="button"
                            className="text-destructive hover:underline"
                            onClick={() =>
                              setPendingFiles((prev) => ({ ...prev, [slot.kind]: null }))
                            }
                          >
                            إزالة
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="grid gap-2 rounded-lg border p-3 text-sm sm:grid-cols-2">
              <div>
                <strong>الاسم:</strong> {fullName || "—"}
              </div>
              <div>
                <strong>نوع العضوية:</strong> {selectedCategory?.nameAr ?? "—"}
              </div>
              <div>
                <strong>الهوية:</strong> {isEgyptian ? nationalId || "—" : passportNo || "—"}
              </div>
              <div>
                <strong>تاريخ الميلاد:</strong> {birthDate || "—"}
              </div>
              <div>
                <strong>المحمول:</strong> {phone || "—"}
              </div>
              <div>
                <strong>تاريخ الطلب:</strong> {todayStr}
              </div>
            </div>

            <label className="flex items-start gap-2 rounded-lg border p-3 text-sm">
              <Checkbox
                checked={declarationAccepted}
                onCheckedChange={(v) => setDeclarationAccepted(Boolean(v))}
              />
              <span>
                أقر بصحة جميع البيانات الواردة في طلب العضوية، والالتزام باللوائح والنظم المعمول بها
                في مركز التنمية الشبابية لمدينة أبنوب
                {requiresGuardian
                  ? "، وبموافقة ولي الأمر على انضمام القاصر ومشاركته في كافة أنشطة المركز."
                  : "."}
              </span>
            </label>
          </CardContent>
        </Card>
      )}

      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
        >
          السابق
        </Button>

        {step < 4 ? (
          <Button
            type="button"
            onClick={() => setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4)}
          >
            التالي
          </Button>
        ) : (
          <Button
            type="button"
            disabled={submitting || !declarationAccepted}
            onClick={handleSubmit}
          >
            {submitting ? "جاري حفظ الطلب..." : "حفظ طلب العضوية"}
          </Button>
        )}
      </div>
    </div>
  );
}
