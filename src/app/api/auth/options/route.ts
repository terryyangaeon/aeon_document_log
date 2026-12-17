import { mailerEnabled } from "@/lib/mailer";

export async function GET() {
  const sso = Boolean(
    process.env.SSO_CLIENT_ID &&
      process.env.SSO_CLIENT_SECRET &&
      process.env.SSO_TENANT_ID
  );
  const otp = mailerEnabled();
  const password = process.env.PASSWORD_LOGIN !== "0";

  return Response.json({ sso, otp, password });
}
