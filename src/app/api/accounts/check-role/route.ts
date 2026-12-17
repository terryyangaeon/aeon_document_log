import { requireAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await requireAuth();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const sessionRole = (session as { user: { role?: string } }).user.role || "user";
  const email = session.user?.email;

  if (!email) {
    return Response.json({ role: sessionRole, businessUnits: [] });
  }

  try {
    const appUser = await prisma.appUser.findUnique({
      where: { email },
      select: { role: true, businessUnits: true, isActive: true },
    });
    if (appUser?.isActive) {
      return Response.json({
        role: appUser.role,
        businessUnits: appUser.businessUnits || [],
      });
    }
  } catch {
    // Fall back to session role
  }

  return Response.json({ role: sessionRole, businessUnits: [] });
}
