import { redirect } from "next/navigation";
import { getCurrentSession, type AuthSession } from "@/lib/auth";

export async function requirePageSession(
  requiredAnyPermissions?: string[],
): Promise<AuthSession> {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (session.user.mustChangePassword) {
    redirect("/change-password");
  }
  if (
    requiredAnyPermissions &&
    requiredAnyPermissions.length > 0 &&
    !requiredAnyPermissions.some((p) => session.permissions.has(p))
  ) {
    redirect("/");
  }
  return session;
}
