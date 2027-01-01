import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageSession } from "@/lib/page-auth";
import { PRINT_HEADER_LINES } from "@/lib/brand";
import { getMemberProfileQuery } from "@/modules/members/queries/member-queries";
import { PrintButton } from "@/modules/members/components/PrintButton";
import { Button } from "@/components/ui/button";
import { ACTIVITY_LABELS } from "@/modules/members/components/status-badges";

export default async function PrintMemberApplicationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePageSession(["members.member.view"]);
  const { id } = await params;
  const profile = await getMemberProfileQuery(session, id);
  if (!profile) notFound();

  const { member, category, guardian, familyMembers } = profile;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 text-sm">
      <div className="no-print flex items-center justify-between border-b pb-3">
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href={`/members/${member.id}`} />}
        >
          رجوع لملف العضو
        </Button>
        <PrintButton label="طباعة الاستمارة والإقرار" />
      </div>

      {/* Official Header */}
      <div className="border-b-2 border-black pb-3 text-center">
        <div className="font-bold">{PRINT_HEADER_LINES[0]}</div>
        <div className="text-xs">{PRINT_HEADER_LINES[1]}</div>
        <div className="text-base font-bold">{PRINT_HEADER_LINES[2]}</div>
        <h1 className="mt-2 text-lg font-extrabold">
          استمارة طلب التحاق ({category.nameAr})
        </h1>
        <div className="mt-1 text-xs">
          رقم الطلب: {member.applicationNo} — تاريخ الطلب: {member.applicationDate}
          {member.memberNo ? ` — رقم العضوية: ${member.memberNo}` : ""}
        </div>
      </div>

      {/* Applicant Details */}
      <table className="w-full border-collapse border border-black text-xs">
        <tbody>
          <tr>
            <td className="border border-black bg-neutral-100 p-2 font-semibold">الاسم الكامل</td>
            <td className="border border-black p-2" colSpan={3}>
              {member.fullName}
            </td>
          </tr>
          <tr>
            <td className="border border-black bg-neutral-100 p-2 font-semibold">
              الرقم القومي / الجواز
            </td>
            <td className="border border-black p-2 font-mono" dir="ltr">
              {member.nationalId ?? member.passportNo ?? "—"}
            </td>
            <td className="border border-black bg-neutral-100 p-2 font-semibold">تاريخ الميلاد</td>
            <td className="border border-black p-2">{member.birthDate}</td>
          </tr>
          <tr>
            <td className="border border-black bg-neutral-100 p-2 font-semibold">الوظيفة</td>
            <td className="border border-black p-2">{member.job || "—"}</td>
            <td className="border border-black bg-neutral-100 p-2 font-semibold">جهة العمل</td>
            <td className="border border-black p-2">{member.workplace || "—"}</td>
          </tr>
          <tr>
            <td className="border border-black bg-neutral-100 p-2 font-semibold">العنوان</td>
            <td className="border border-black p-2" colSpan={3}>
              {member.address} — {member.district || "أبنوب"} — {member.governorate || "أسيوط"}
            </td>
          </tr>
          <tr>
            <td className="border border-black bg-neutral-100 p-2 font-semibold">المحمول</td>
            <td className="border border-black p-2" dir="ltr">
              {member.phone}
            </td>
            <td className="border border-black bg-neutral-100 p-2 font-semibold">
              الأنشطة والهواية
            </td>
            <td className="border border-black p-2">
              {member.supportedActivities.map((a) => ACTIVITY_LABELS[a] ?? a).join("، ") || "—"}{" "}
              {member.favoriteHobby ? `(${member.favoriteHobby})` : ""}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Family Members Table (if WORKING) */}
      {familyMembers.length > 0 && (
        <div className="space-y-2">
          <h2 className="font-bold">بيان أفراد الأسرة التابعين:</h2>
          <table className="w-full border-collapse border border-black text-xs">
            <thead>
              <tr className="bg-neutral-100">
                <th className="border border-black p-1.5 text-right">الاسم</th>
                <th className="border border-black p-1.5 text-right">صلة القرابة</th>
                <th className="border border-black p-1.5 text-right">تاريخ الميلاد</th>
              </tr>
            </thead>
            <tbody>
              {familyMembers.map((fm) => (
                <tr key={fm.id}>
                  <td className="border border-black p-1.5">{fm.name}</td>
                  <td className="border border-black p-1.5">{fm.relation}</td>
                  <td className="border border-black p-1.5">{fm.birthDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Declaration & Signatures */}
      <div className="space-y-4 rounded border border-black p-3 text-xs">
        <p className="leading-relaxed">
          أقر أنا الموقع أدناه بصحة كافة البيانات الواردة في هذه الاستمارة، وأتعهد بالالتزام الكامل
          بلائحة النظام الأساسي لمركز التنمية الشبابية لمدينة أبنوب وقرارات مجلس الإدارة.
        </p>
        <div className="grid grid-cols-3 gap-4 pt-6 text-center font-semibold">
          <div>توقيع مقدم الطلب: .................</div>
          <div>المدير التنفيذي: .................</div>
          <div>رئيس مجلس الإدارة: .................</div>
        </div>
      </div>

      {/* Guardian Consent Form if under 18 */}
      {guardian && (
        <div className="space-y-3 border-t-2 border-dashed border-black pt-6">
          <h2 className="text-center text-base font-extrabold">إقرار ولي أمر</h2>
          <p className="leading-loose">
            أقر أنا / <strong>{guardian.name}</strong>، الحامل للرقم القومي رقم{" "}
            <strong className="font-mono" dir="ltr">
              {guardian.nationalId}
            </strong>{" "}
            وهاتف رقم <strong dir="ltr">{guardian.phone}</strong>، بصفتي ولي أمر الابن/الابنة{" "}
            <strong>{member.fullName}</strong>، بموافقتي الكاملة على انضمامه لعضوية مركز التنمية
            الشبابية لمدينة أبنوب ومشاركته في كافة الأنشطة الرياضية والاجتماعية والثقافية بالمركز.
          </p>
          <div className="grid grid-cols-2 gap-4 pt-6 text-center text-xs font-semibold">
            <div>توقيع ولي الأمر: ..............................</div>
            <div>التاريخ: {member.applicationDate}</div>
          </div>
        </div>
      )}
    </div>
  );
}
