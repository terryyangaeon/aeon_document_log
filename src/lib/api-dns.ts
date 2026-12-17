import crypto from "node:crypto";
import dns from "node:dns/promises";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export function normalizeDnsHost(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return "";
  try {
    const withScheme = trimmed.includes("://") ? trimmed : `https://${trimmed}`;
    return new URL(withScheme).hostname.toLowerCase();
  } catch {
    return trimmed.replace(/^https?:\/\//, "").split("/")[0].split(":")[0];
  }
}

export function generateApiKey(): {
  rawKey: string;
  keyHash: string;
  keyPrefix: string;
} {
  const rawKey = `adl_${crypto.randomBytes(24).toString("hex")}`;
  const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");
  const keyPrefix = `${rawKey.slice(0, 12)}...`;
  return { rawKey, keyHash, keyPrefix };
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function formatApiKeyPrefix(rawKey: string): string {
  return `${rawKey.slice(0, 12)}...`;
}

function getEncryptionKey(): Buffer {
  const secret =
    process.env.APP_SECRET || process.env.NEXTAUTH_SECRET || "aeon-doc-log-key";
  return crypto.createHash("sha256").update(`api-key:${secret}`).digest();
}

export function encryptApiKey(rawKey: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(rawKey, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptApiKey(stored: string | null | undefined): string | null {
  if (!stored) return null;
  const parts = stored.split(":");
  if (parts.length !== 3) return null;
  try {
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getEncryptionKey(),
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

function matchesApiKey(rawKey: string, storedHash: string): boolean {
  const a = Buffer.from(hashApiKey(rawKey), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function extractApiKey(request: NextRequest): string | null {
  const direct = request.headers.get("x-api-key")?.trim();
  if (direct) return direct;
  const auth = request.headers.get("authorization")?.trim();
  if (auth && /^bearer\s+/i.test(auth)) {
    return auth.replace(/^bearer\s+/i, "").trim();
  }
  return null;
}

function extractHeaderHost(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function getClientIps(request: NextRequest): string[] {
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const ips: string[] = [];

  if (forwarded) {
    for (const part of forwarded.split(",")) {
      const ip = part.trim().replace(/^::ffff:/, "");
      if (ip) ips.push(ip);
    }
  }
  if (realIp) {
    const ip = realIp.trim().replace(/^::ffff:/, "");
    if (ip && !ips.includes(ip)) ips.push(ip);
  }
  return ips;
}

export async function verifyDefinedDns(
  request: NextRequest,
  opts?: { isPreflight?: boolean }
) {
  const integrations = await prisma.apiIntegration.findMany({
    where: { isActive: true },
    orderBy: { id: "asc" },
  });

  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  const originHost = extractHeaderHost(originHeader);
  const refererHost = extractHeaderHost(refererHeader);
  const providedKey = extractApiKey(request);

  // CORS preflight (OPTIONS) does not include custom headers like X-API-Key
  if (opts?.isPreflight && originHost) {
    const matched = integrations.find(
      (item) => normalizeDnsHost(item.dns) === originHost
    );
    if (matched) {
      return {
        allowed: true as const,
        integration: matched,
        corsOrigin: originHeader || undefined,
      };
    }
    return { allowed: false as const, integration: null, corsOrigin: undefined };
  }

  // 1. If an X-API-Key is provided, match it against active integrations
  if (providedKey) {
    const matchedByKey = integrations.find(
      (item) => item.apiKeyHash && matchesApiKey(providedKey, item.apiKeyHash)
    );
    if (!matchedByKey) {
      return {
        allowed: false as const,
        integration: null,
        corsOrigin: undefined,
        reason: "Invalid API key",
      };
    }
    // If Origin/Referer is present, it must also match this key's Defined DNS
    const callerHost = originHost || refererHost;
    if (callerHost && normalizeDnsHost(matchedByKey.dns) !== callerHost) {
      return {
        allowed: false as const,
        integration: null,
        corsOrigin: undefined,
        reason: "Origin does not match the Defined DNS for this API key",
      };
    }
    return {
      allowed: true as const,
      integration: matchedByKey,
      corsOrigin: originHeader || undefined,
    };
  }

  // 2. Fallback for legacy entries without an API key configured
  if (originHost || refererHost) {
    const callerHost = originHost || refererHost;
    const matched = integrations.find(
      (item) => normalizeDnsHost(item.dns) === callerHost && !item.apiKeyHash
    );
    if (matched) {
      return {
        allowed: true as const,
        integration: matched,
        corsOrigin: originHeader || undefined,
      };
    }
  }

  const clientIps = getClientIps(request);
  if (clientIps.length > 0) {
    for (const item of integrations) {
      if (item.apiKeyHash) continue;
      const host = normalizeDnsHost(item.dns);
      if (!host) continue;
      if (
        (host === "localhost" || host === "127.0.0.1") &&
        clientIps.some((ip) => ip === "127.0.0.1" || ip === "::1")
      ) {
        return {
          allowed: true as const,
          integration: item,
          corsOrigin: originHeader || undefined,
        };
      }
      try {
        const records = await dns.lookup(host, { all: true });
        const resolvedIps = records.map((r) => r.address.replace(/^::ffff:/, ""));
        if (clientIps.some((ip) => resolvedIps.includes(ip))) {
          return {
            allowed: true as const,
            integration: item,
            corsOrigin: originHeader || undefined,
          };
        }
      } catch {
        // Ignore unresolvable DNS entries
      }
    }
  }

  return {
    allowed: false as const,
    integration: null,
    corsOrigin: undefined,
    reason: "Missing or invalid X-API-Key / unauthorized Defined DNS",
  };
}

export function buildCorsHeaders(corsOrigin?: string): Record<string, string> {
  if (!corsOrigin) return {};
  return {
    "Access-Control-Allow-Origin": corsOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-API-Key, Authorization",
    Vary: "Origin",
  };
}
