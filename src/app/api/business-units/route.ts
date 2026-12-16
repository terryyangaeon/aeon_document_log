import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAuth } from "@/lib/api-auth";

export async function GET(request: NextRequest) {
  const session = await requireAuth();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const activeOnly = searchParams.get("active") === "true";

  const units = await prisma.businessUnit.findMany({
    where: activeOnly ? { isActive: true } : undefined,
    orderBy: [{ id: "asc" }],
  });
  return Response.json(units);
}

export async function POST(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return Response.json({ error: "Forbidden: Admin access required" }, { status: 403 });
  }

  const body = await request.json();
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const isActive = typeof body.isActive === "boolean" ? body.isActive : true;

  if (!name || !code) {
    return Response.json({ error: "Business Unit name and code are required" }, { status: 400 });
  }

  const existing = await prisma.businessUnit.findUnique({ where: { code } });
  if (existing) {
    return Response.json({ error: `Business Unit code "${code}" already exists` }, { status: 409 });
  }

  const created = await prisma.businessUnit.create({
    data: { name, code, isActive },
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
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const isActive = typeof body.isActive === "boolean" ? body.isActive : true;

  if (!id || !name || !code) {
    return Response.json({ error: "ID, name, and code are required" }, { status: 400 });
  }

  const duplicate = await prisma.businessUnit.findFirst({
    where: { code, NOT: { id } },
  });
  if (duplicate) {
    return Response.json({ error: `Business Unit code "${code}" already exists` }, { status: 409 });
  }

  const updated = await prisma.businessUnit.update({
    where: { id },
    data: { name, code, isActive },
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

  await prisma.businessUnit.delete({ where: { id } });
  return Response.json({ success: true });
}
