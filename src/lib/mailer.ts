// Sends email through Microsoft Graph, app-only (client credentials), from one sender mailbox.
// Ported from email-otp-login/reference/mailer.js.

export interface AppName {
  zh: string;
  en: string;
}

export const DOC_LOG_APP_NAME: AppName = {
  zh: "文件記錄",
  en: "AEON Document Log",
};

let cachedToken: string | null = null;
let cachedTokenExp = 0;

export function getMailSender(): string {
  return (process.env.MAIL_SENDER || "noreply@aeondelightasia.com").trim();
}

export function mailerEnabled(): boolean {
  return Boolean(
    getMailSender() &&
      process.env.SSO_TENANT_ID &&
      process.env.SSO_CLIENT_ID &&
      process.env.SSO_CLIENT_SECRET
  );
}

async function getGraphToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedTokenExp - 60_000) {
    return cachedToken;
  }

  const tenantId = process.env.SSO_TENANT_ID || "";
  const clientId = process.env.SSO_CLIENT_ID || "";
  const clientSecret = process.env.SSO_CLIENT_SECRET || "";

  const res = await fetch(
    `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "client_credentials",
        scope: "https://graph.microsoft.com/.default",
      }),
    }
  );

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };

  if (!res.ok || !json.access_token) {
    throw new Error(
      "Could not sign in to Microsoft Graph: " +
        String(json.error_description || json.error || res.status).split("\r\n")[0]
    );
  }

  cachedToken = json.access_token;
  cachedTokenExp = Date.now() + (json.expires_in || 3600) * 1000;
  return cachedToken;
}

export async function sendGraphMail(
  to: string,
  subject: string,
  html: string
): Promise<void> {
  if (!mailerEnabled()) {
    throw new Error(
      "Email sending is not configured (needs SSO_TENANT_ID, SSO_CLIENT_ID, SSO_CLIENT_SECRET, and MAIL_SENDER)."
    );
  }

  const sender = getMailSender();
  const token = await getGraphToken();

  const res = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`,
    {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          subject,
          body: { contentType: "HTML", content: html },
          toRecipients: [{ emailAddress: { address: to } }],
        },
        saveToSentItems: false,
      }),
    }
  );

  if (res.status === 202) return;

  const json = (await res.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string };
  };
  const msg =
    (json.error && `${json.error.code || "Error"}: ${json.error.message || ""}`) ||
    `HTTP ${res.status}`;

  if (res.status === 401 || res.status === 403) {
    throw new Error(
      `The app is not allowed to send email as ${sender} (${msg}). In Entra → App registrations → this app → ` +
        `API permissions, add Microsoft Graph › Application › Mail.Send and grant admin consent; if an Exchange application ` +
        `access policy is in place, make sure it includes ${sender} (it can take up to an hour to apply).`
    );
  }
  if (res.status === 404) {
    throw new Error(`Sender mailbox ${sender} was not found (${msg}).`);
  }
  throw new Error(`Sending email failed: ${msg}`);
}

const esc = (s: string) =>
  String(s).replace(/[&<>"]/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch] || ch)
  );

export function codeEmail(
  appName: AppName,
  code: string,
  minutes: number,
  heading?: string
): string {
  return `<!doctype html><html><body style="margin:0;background:#f5f5f4;font-family:Segoe UI,Microsoft JhengHei,Arial,sans-serif;color:#1c1917">
<div style="max-width:480px;margin:24px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e7e5e4">
  <div style="background:#FFCC00;padding:16px 22px;font-weight:700;font-size:16px">${esc(appName.zh)} · ${esc(appName.en)}</div>
  <div style="padding:22px">
    <p style="margin:0 0 6px">${esc(heading || "你的登入驗證碼 · Your sign-in code:")}</p>
    <p style="font-size:34px;font-weight:800;letter-spacing:8px;margin:8px 0 14px;color:#1e3a5f">${esc(code)}</p>
    <p style="margin:0 0 4px;font-size:13px;color:#57534e">驗證碼 ${minutes} 分鐘內有效,只可使用一次。 · Valid for ${minutes} minutes, single use.</p>
    <p style="margin:14px 0 0;font-size:12px;color:#78716c">如非本人操作,請忽略此電郵。切勿將驗證碼告訴任何人。<br>
      If you didn't try to sign in, ignore this email. Never share this code with anyone.</p>
  </div>
</div></body></html>`;
}
