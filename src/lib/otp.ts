// Email one-time sign-in codes (OTP) backed by Prisma LoginCode.
// Ported from email-otp-login/reference/otp.js:
// 6 digits from crypto.randomInt · HMAC-SHA256 only · valid 10 min · single use ·
// newest code only · void after 5 wrong tries · 1/min & 5/hr per address.

import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

const TTL_MS = 10 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const MAX_ATTEMPTS = 5;
const DIGITS = 6;

const fallbackRandomKey = crypto.randomBytes(32);

function getHmacKey(): Buffer {
  const secret = process.env.APP_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) return fallbackRandomKey;
  return crypto.createHash("sha256").update("otp:" + secret).digest();
}

function hmacCode(email: string, code: string): string {
  return crypto
    .createHmac("sha256", getHmacKey())
    .update(`${email}|${code}`)
    .digest("hex");
}

export class OtpError extends Error {
  status: number;
  retryIn?: number;

  constructor(message: string, status: number, retryIn?: number) {
    super(message);
    this.status = status;
    this.retryIn = retryIn;
  }
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Per-IP sliding-window rate limiter
const ipBuckets = new Map<string, number[]>();

export function checkIpRateLimit(
  bucketKey: string,
  maxCount: number,
  windowMs: number
): { allowed: boolean; retryIn: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (ipBuckets.get(bucketKey) || []).filter((t) => t > cutoff);
  if (timestamps.length >= maxCount) {
    const oldest = timestamps[0];
    const retryIn = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    ipBuckets.set(bucketKey, timestamps);
    return { allowed: false, retryIn };
  }
  timestamps.push(now);
  ipBuckets.set(bucketKey, timestamps);
  return { allowed: true, retryIn: 0 };
}

export async function issueOtp(
  emailInput: string
): Promise<{ code: string; expiresInMin: number }> {
  const email = emailInput.trim().toLowerCase();
  const now = Date.now();
  const windowStart = BigInt(now - RATE_WINDOW_MS);

  const recent = await prisma.loginCode.findMany({
    where: { email, createdAt: { gt: windowStart } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });

  if (recent.length > 0 && now - Number(recent[0].createdAt) < RESEND_AFTER_MS) {
    const wait = Math.ceil((RESEND_AFTER_MS - (now - Number(recent[0].createdAt))) / 1000);
    throw new OtpError(
      `請於 ${wait} 秒後再試。 · Please wait ${wait} s before asking for another code.`,
      429,
      wait
    );
  }

  if (recent.length >= MAX_PER_WINDOW) {
    throw new OtpError(
      "驗證碼請求次數過多，請稍後再試。 · Too many codes requested — try again later.",
      429,
      300
    );
  }

  const code = String(crypto.randomInt(0, 10 ** DIGITS)).padStart(DIGITS, "0");

  await prisma.loginCode.deleteMany({
    where: { expiresAt: { lt: BigInt(now - 24 * 3600 * 1000) } },
  });

  await prisma.loginCode.updateMany({
    where: { email, used: false },
    data: { used: true },
  });

  await prisma.loginCode.create({
    data: {
      email,
      codeHash: hmacCode(email, code),
      createdAt: BigInt(now),
      expiresAt: BigInt(now + TTL_MS),
    },
  });

  return { code, expiresInMin: Math.round(TTL_MS / 60_000) };
}

export async function verifyOtp(emailInput: string, codeInput: string): Promise<boolean> {
  const email = emailInput.trim().toLowerCase();
  const code = String(codeInput || "").replace(/\D/g, "");
  if (code.length !== DIGITS) return false;

  const now = BigInt(Date.now());
  const row = await prisma.loginCode.findFirst({
    where: { email, used: false, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });

  if (!row) return false;

  const expected = Buffer.from(row.codeHash, "hex");
  const actual = Buffer.from(hmacCode(email, code), "hex");
  const match =
    expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

  if (match) {
    await prisma.loginCode.update({
      where: { id: row.id },
      data: { used: true },
    });
    return true;
  }

  const nextAttempts = row.attempts + 1;
  await prisma.loginCode.update({
    where: { id: row.id },
    data: {
      attempts: nextAttempts,
      used: nextAttempts >= MAX_ATTEMPTS,
    },
  });
  return false;
}

export function verifyScryptPassword(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(hashHex, "hex");
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}
