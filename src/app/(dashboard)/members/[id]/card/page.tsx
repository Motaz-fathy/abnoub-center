import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requirePageSession } from "@/lib/page-auth";
import { PRINT_HEADER_LINES } from "@/lib/brand";
import { getMemberProfileQuery } from "@/modules/members/queries/member-queries";
import { PrintButton } from "@/modules/members/components/PrintButton";
import { Button } from "@/components/ui/button";

export default async function MemberCardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePageSession(["members.member.view"]);
  const { id } = await params;
  const profile = await getMemberProfileQuery(session, id);
  if (!profile || !profile.member.memberNo) notFound();

  const { member, category, subscriptions } = profile;
  const memberNo = member.memberNo!;
  const latestEnd = subscriptions[0]?.endsAt ?? "—";

  // Hard constraint (§6): QR code encodes ONLY the member number.
  const qrDataUrl = await QRCode.toDataURL(memberNo, {
    width: 140,
    margin: 1,
    errorCorrectionLevel: "M",
  });

  return (
    <div className="mx-auto max-w-xl space-y-6 p-6">
      <div className="no-print flex items-center justify-between border-b pb-3">
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href={`/members/${member.id}`} />}
        >
          رجوع لملف العضو
        </Button>
        <PrintButton label="طباعة الكارنيه" />
      </div>

      {/* Printable ID Card */}
      <div className="border-primary mx-auto w-90 overflow-hidden rounded-xl border-2 bg-white shadow-sm">
        <div className="bg-primary px-4 py-2.5 text-center text-white">
          <div className="text-[10px] opacity-90">{PRINT_HEADER_LINES[0]}</div>
          <div className="text-xs font-bold">{PRINT_HEADER_LINES[2]}</div>
        </div>

        <div className="flex items-center gap-3 p-4">
          <div className="flex-1 space-y-1.5 text-xs">
            <div className="text-primary text-sm font-bold">
              {member.fullName}
            </div>
            <div>
              <span className="text-neutral-500">رقم العضوية: </span>
              <strong className="font-mono" dir="ltr">
                {member.memberNo}
              </strong>
            </div>
            <div>
              <span className="text-neutral-500">نوع العضوية: </span>
              <strong>{category.nameAr}</strong>
            </div>
            <div>
              <span className="text-neutral-500">سارٍ حتى: </span>
              <strong>{latestEnd}</strong>
            </div>
          </div>

          <div className="flex flex-col items-center gap-2">
            {member.photoFileId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/files/${member.photoFileId}`}
                alt={member.fullName}
                className="size-16 rounded border object-cover"
              />
            ) : (
              <div className="bg-primary/10 text-primary flex size-16 items-center justify-center rounded border text-lg font-bold">
                {member.fullName.charAt(0)}
              </div>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`QR ${member.memberNo}`}
              className="size-20"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
