import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { listUserNotificationsQuery } from "@/modules/work/queries/work-queries";

export async function GET() {
  const session = await getCurrentSession();
  if (!session || session.user.mustChangePassword) {
    return NextResponse.json({ items: [] }, { status: session ? 403 : 401 });
  }
  const items = await listUserNotificationsQuery(session.user.id);
  return NextResponse.json({ items });
}
