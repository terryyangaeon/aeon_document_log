import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import {
  codeEmail,
  DOC_LOG_APP_NAME,
  mailerEnabled,
  sendGraphMail,
} from "@/lib/mailer";

export async function POST(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: "Forbidden" }, { status: 403 });

  if (!mailerEnabled()) {
    return Response.json(
      { error: "Email sending is not configured." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const to = typeof body.to === "string" ? body.to.trim() : "";
  if (!to || !to.includes("@")) {
    return Response.json({ error: "Valid recipient email is required" }, { status: 400 });
  }

  try {
    await sendGraphMail(
      to,
      `${DOC_LOG_APP_NAME.en} · test email`,
      codeEmail(
        DOC_LOG_APP_NAME,
        "123456",
        10,
        "測試電郵 — 寄信設定正常 · Test email — mail setup works (sample code):"
      )
    );
    return Response.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send test email";
    return Response.json({ error: message }, { status: 502 });
  }
}
