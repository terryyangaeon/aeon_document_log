import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/api-auth";
import {
  formatApiKeyPrefix,
  generateApiKey,
  hashApiKey,
  normalizeDnsHost,
} from "@/lib/api-dns";

function serializeIntegration(item: {
  id: number;
  name: string;
  dns: string;
  apiKeyPrefix: string | null;
  defaultPrefix: string | null;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: item.id,
    name: item.name,
    dns: item.dns,
    apiKeyPrefix: item.apiKeyPrefix,
    defaultPrefix: item.defaultPrefix,
    description: item.description,
    isActive: item.isActive,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export async function GET() {
  const session = await requireAdmin();
  if (!session) {
    return Response.json({ error: "Forbidden: Admin access required" }, { status: 403 });
  }

  const items = await prisma.apiIntegration.findMany({
    orderBy: { id: "asc" },
  });
  return Response.json(items.map(serializeIntegration));
}

export async function POST(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return Response.json({ error: "Forbidden: Admin access required" }, { status: 403 });
  }

  const body = await request.json();
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const dnsHost = typeof body.dns === "string" ? normalizeDnsHost(body.dns) : "";
  const defaultPrefix =
    typeof body.defaultPrefix === "string" && body.defaultPrefix.trim()
      ? body.defaultPrefix.trim().toUpperCase()
      : null;
  const description =
    typeof body.description === "string" && body.description.trim()
      ? body.description.trim()
      : null;
  const isActive = typeof body.isActive === "boolean" ? body.isActive : true;

  if (!name || !dnsHost) {
    return Response.json({ error: "Name and Defined DNS are required" }, { status: 400 });
  }

  const existing = await prisma.apiIntegration.findUnique({ where: { dns: dnsHost } });
  if (existing) {
    return Response.json({ error: "This DNS is already configured" }, { status: 409 });
  }

  const providedApiKey =
    typeof body.apiKey === "string" && body.apiKey.trim()
      ? body.apiKey.trim()
      : "";

  const { rawKey, keyHash, keyPrefix } = providedApiKey
    ? {
        rawKey: providedApiKey,
        keyHash: hashApiKey(providedApiKey),
        keyPrefix: formatApiKeyPrefix(providedApiKey),
      }
    : generateApiKey();

  const created = await prisma.apiIntegration.create({
    data: {
      name,
      dns: dnsHost,
      apiKeyHash: keyHash,
      apiKeyPrefix: keyPrefix,
      defaultPrefix,
      description,
      isActive,
    },
  });
  return Response.json(
    { ...serializeIntegration(created), apiKey: rawKey },
    { status: 201 }
  );
}

export async function PUT(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return Response.json({ error: "Forbidden: Admin access required" }, { status: 403 });
  }

  const body = await request.json();
  const id = Number(body.id);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const dnsHost = typeof body.dns === "string" ? normalizeDnsHost(body.dns) : "";
  const defaultPrefix =
    typeof body.defaultPrefix === "string" && body.defaultPrefix.trim()
      ? body.defaultPrefix.trim().toUpperCase()
      : null;
  const description =
    typeof body.description === "string" && body.description.trim()
      ? body.description.trim()
      : null;
  const isActive = typeof body.isActive === "boolean" ? body.isActive : true;
  const regenerateKey = body.regenerateKey === true;

  if (!id || !name || !dnsHost) {
    return Response.json({ error: "ID, Name, and Defined DNS are required" }, { status: 400 });
  }

  const duplicate = await prisma.apiIntegration.findFirst({
    where: { dns: dnsHost, NOT: { id } },
  });
  if (duplicate) {
    return Response.json({ error: "This DNS is already configured" }, { status: 409 });
  }

  const providedApiKey =
    typeof body.apiKey === "string" && body.apiKey.trim()
      ? body.apiKey.trim()
      : "";

  let newRawKey: string | undefined;
  let keyUpdate: { apiKeyHash?: string; apiKeyPrefix?: string } = {};
  if (providedApiKey) {
    newRawKey = providedApiKey;
    keyUpdate = {
      apiKeyHash: hashApiKey(providedApiKey),
      apiKeyPrefix: formatApiKeyPrefix(providedApiKey),
    };
  } else if (regenerateKey) {
    const generated = generateApiKey();
    newRawKey = generated.rawKey;
    keyUpdate = {
      apiKeyHash: generated.keyHash,
      apiKeyPrefix: generated.keyPrefix,
    };
  }

  const updated = await prisma.apiIntegration.update({
    where: { id },
    data: { name, dns: dnsHost, defaultPrefix, description, isActive, ...keyUpdate },
  });
  return Response.json({
    ...serializeIntegration(updated),
    ...(newRawKey ? { apiKey: newRawKey } : {}),
  });
}

export async function DELETE(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return Response.json({ error: "Forbidden: Admin access required" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = parseInt(searchParams.get("id") || "0", 10);
  if (!id) {
    return Response.json({ error: "Missing id" }, { status: 400 });
  }

  await prisma.apiIntegration.delete({ where: { id } });
  return Response.json({ success: true });
}
