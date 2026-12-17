import { requireAdmin } from "@/lib/api-auth";
import { getMailSender, mailerEnabled } from "@/lib/mailer";

export async function GET() {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: "Forbidden" }, { status: 403 });

  return Response.json({
    enabled: mailerEnabled(),
    sender: getMailSender(),
  });
}
