import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/api-auth";

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function normalizeRole(raw: unknown): "admin" | "site_admin" | "user" {
  if (raw === "admin") return "admin";
  if (raw === "site_admin") return "site_admin";
  return "user";
}

function serializeUser(u: {
  id: number;
  email: string;
  name: string;
  accountType: string;
  passwordHash: string | null;
  role: string;
  businessUnits: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    accountType: u.accountType === "email" ? "email" : "sso",
    hasPassword: Boolean(u.passwordHash),
    role: normalizeRole(u.role),
    businessUnits: u.businessUnits || [],
    isActive: u.isActive,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function normalizeBus(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim().toUpperCase())
        .filter(Boolean)
    )
  );
}

export async function GET() {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: "Forbidden" }, { status: 403 });

  const users = await prisma.appUser.findMany({
    orderBy: [{ email: "asc" }],
  });
  return Response.json(users.map(serializeUser));
}

export async function POST(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json();
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const accountType = body.accountType === "email" ? "email" : "sso";
  const role = normalizeRole(body.role);
  const isActive = typeof body.isActive === "boolean" ? body.isActive : true;
  const businessUnits = role === "admin" ? [] : normalizeBus(body.businessUnits);
  const rawPassword = typeof body.password === "string" ? body.password : "";

  if (!email || !name) {
    return Response.json({ error: "Email and Name are required" }, { status: 400 });
  }

  let passwordHash: string | null = null;
  if (accountType === "email" && rawPassword) {
    if (rawPassword.length < 6) {
      return Response.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }
    passwordHash = hashPassword(rawPassword);
  }

  const existing = await prisma.appUser.findUnique({ where: { email } });
  if (existing) {
    return Response.json({ error: "A user with this email already exists" }, { status: 409 });
  }

  const user = await prisma.appUser.create({
    data: {
      email,
      name,
      accountType,
      passwordHash,
      role,
      businessUnits,
      isActive,
    },
  });
  return Response.json(serializeUser(user), { status: 201 });
}

export async function PUT(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json();
  const id = Number(body.id);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const accountType = body.accountType === "email" ? "email" : "sso";
  const role = normalizeRole(body.role);
  const isActive = typeof body.isActive === "boolean" ? body.isActive : true;
  const businessUnits = role === "admin" ? [] : normalizeBus(body.businessUnits);
  const rawPassword = typeof body.password === "string" ? body.password : "";
  const removePassword = body.removePassword === true;

  if (!id || !email || !name) {
    return Response.json({ error: "ID, Email, and Name are required" }, { status: 400 });
  }

  const existing = await prisma.appUser.findUnique({ where: { id } });
  if (!existing) {
    return Response.json({ error: "User not found" }, { status: 404 });
  }

  const duplicate = await prisma.appUser.findFirst({
    where: { email, NOT: { id } },
  });
  if (duplicate) {
    return Response.json({ error: "A user with this email already exists" }, { status: 409 });
  }

  let passwordHash = existing.passwordHash;
  if (accountType === "sso") {
    passwordHash = null;
  } else if (removePassword) {
    passwordHash = null;
  } else if (rawPassword) {
    if (rawPassword.length < 6) {
      return Response.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }
    passwordHash = hashPassword(rawPassword);
  }

  const user = await prisma.appUser.update({
    where: { id },
    data: {
      email,
      name,
      accountType,
      passwordHash,
      role,
      businessUnits,
      isActive,
    },
  });
  return Response.json(serializeUser(user));
}

export async function DELETE(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const id = parseInt(searchParams.get("id") || "0", 10);
  if (!id) {
    return Response.json({ error: "Missing id" }, { status: 400 });
  }

  await prisma.appUser.delete({ where: { id } });
  return Response.json({ success: true });
}
