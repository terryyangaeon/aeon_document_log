import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkIpRateLimit, delay, issueOtp, OtpError } from "@/lib/otp";
import {
  codeEmail,
  DOC_LOG_APP_NAME,
  mailerEnabled,
  sendGraphMail,
} from "@/lib/mailer";

function getClientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(request: NextRequest) {
  if (!mailerEnabled()) {
    return Response.json(
      {
        error:
          "電郵驗證碼登入暫未啟用 · Email code sign-in is not available right now.",
      },
      { status: 503 }
    );
  }

  const ip = getClientIp(request);
  const ipLimit = checkIpRateLimit(`otp:req:${ip}`, 20, 3600 * 1000);
  if (!ipLimit.allowed) {
    return Response.json(
      {
        error:
          "請求次數過多，請稍後再試。 · Too many requests — please try again later.",
        retryIn: ipLimit.retryIn,
      },
      { status: 429 }
    );
  }

  let body: { email?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || !email.includes("@")) {
    return Response.json(
      { error: "請輸入有效電郵地址 · Please enter a valid email address." },
      { status: 400 }
    );
  }

  const appUser = await prisma.appUser.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, isActive: true },
  });

  if (!appUser) {
    await delay(300);
    return Response.json(
      {
        code: "not_registered",
        error: "此電郵尚未登記 · Email not yet registered.",
      },
      { status: 404 }
    );
  }

  if (appUser.accountType !== "email") {
    await delay(300);
    return Response.json(
      {
        code: "use_sso",
        error:
          "此電郵使用公司帳戶登入，請按上方公司帳戶按鈕。 · This email uses the company account — use the button above.",
      },
      { status: 400 }
    );
  }

  try {
    const { code, expiresInMin } = await issueOtp(appUser.email);
    const subject = `${code} — ${DOC_LOG_APP_NAME.zh} 登入驗證碼 · sign-in code`;
    const html = codeEmail(DOC_LOG_APP_NAME, code, expiresInMin);
    await sendGraphMail(appUser.email, subject, html);
    return Response.json({ ok: true, expiresInMin, resendAfterSec: 60 });
  } catch (err) {
    if (err instanceof OtpError) {
      return Response.json(
        { error: err.message, retryIn: err.retryIn },
        { status: err.status }
      );
    }
    console.error("OTP email send error:", err);
    return Response.json(
      {
        error:
          "未能寄出驗證碼，請稍後再試或聯絡管理員。 · Could not send sign-in code — please try again or contact an administrator.",
      },
      { status: 502 }
    );
  }
}
