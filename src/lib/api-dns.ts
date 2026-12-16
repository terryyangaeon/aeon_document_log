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

export async function verifyDefinedDns(request: NextRequest) {
  const integrations = await prisma.apiIntegration.findMany({
    where: { isActive: true },
    orderBy: { id: "asc" },
  });

  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  const originHost = extractHeaderHost(originHeader);
  const refererHost = extractHeaderHost(refererHeader);

  if (originHost || refererHost) {
    const callerHost = originHost || refererHost;
    const matched = integrations.find(
      (item) => normalizeDnsHost(item.dns) === callerHost
    );
    if (matched) {
      return {
        allowed: true as const,
        integration: matched,
        corsOrigin: originHeader || undefined,
      };
    }
  }

  // Server-to-server fallback: verify client IP against DNS A/AAAA records of defined DNS entries
  const clientIps = getClientIps(request);
  if (clientIps.length > 0) {
    for (const item of integrations) {
      const host = normalizeDnsHost(item.dns);
      if (!host) continue;
      if ((host === "localhost" || host === "127.0.0.1") && clientIps.some((ip) => ip === "127.0.0.1" || ip === "::1")) {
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
  };
}

export function buildCorsHeaders(corsOrigin?: string): Record<string, string> {
  if (!corsOrigin) return {};
  return {
    "Access-Control-Allow-Origin": corsOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}
