import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/api-auth";
import { normalizeDnsHost } from "@/lib/api-dns";

export async function GET() {
  const session = await requireAdmin();
  if (!session) {
    return Response.json({ error: "Forbidden: Admin access required" }, { status: 403 });
  }

  const items = await prisma.apiIntegration.findMany({
    orderBy: { id: "asc" },
  });
  return Response.json(items);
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

  const created = await prisma.apiIntegration.create({
    data: { name, dns: dnsHost, defaultPrefix, description, isActive },
  });
  return Response.json(created, { status: 201 });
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

  if (!id || !name || !dnsHost) {
    return Response.json({ error: "ID, Name, and Defined DNS are required" }, { status: 400 });
  }

  const duplicate = await prisma.apiIntegration.findFirst({
    where: { dns: dnsHost, NOT: { id } },
  });
  if (duplicate) {
    return Response.json({ error: "This DNS is already configured" }, { status: 409 });
  }

  const updated = await prisma.apiIntegration.update({
    where: { id },
    data: { name, dns: dnsHost, defaultPrefix, description, isActive },
  });
  return Response.json(updated);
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
