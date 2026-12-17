import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildCorsHeaders, verifyDefinedDns } from "@/lib/api-dns";

function parseInputDate(raw?: string): Date | null {
  if (!raw || !raw.trim()) {
    const today = new Date().toISOString().split("T")[0];
    return new Date(today);
  }
  const value = raw.trim();
  const ddmmyyyy = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy] = ddmmyyyy;
    const parsed = new Date(`${yyyy}-${mm}-${dd}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function resolveStaff(input: {
  id?: unknown;
  name?: unknown;
  email?: unknown;
  initial?: unknown;
  staffNo?: unknown;
}) {
  if (input.id !== undefined && input.id !== null && input.id !== "") {
    const numericId = Number(input.id);
    if (!Number.isNaN(numericId)) {
      return prisma.staff.findFirst({ where: { id: numericId, isActive: true } });
    }
  }
  if (typeof input.email === "string" && input.email.trim()) {
    return prisma.staff.findFirst({
      where: { email: { equals: input.email.trim(), mode: "insensitive" }, isActive: true },
    });
  }
  if (typeof input.staffNo === "string" && input.staffNo.trim()) {
    return prisma.staff.findFirst({
      where: { staffNo: { equals: input.staffNo.trim(), mode: "insensitive" }, isActive: true },
    });
  }
  if (typeof input.name === "string" && input.name.trim()) {
    return prisma.staff.findFirst({
      where: { name: { equals: input.name.trim(), mode: "insensitive" }, isActive: true },
    });
  }
  if (typeof input.initial === "string" && input.initial.trim()) {
    return prisma.staff.findFirst({
      where: { initial: { equals: input.initial.trim(), mode: "insensitive" }, isActive: true },
    });
  }
  return null;
}

export async function OPTIONS(request: NextRequest) {
  const check = await verifyDefinedDns(request, { isPreflight: true });
  if (!check.allowed) {
    return Response.json({ error: "Forbidden: DNS not allowed" }, { status: 403 });
  }
  return new Response(null, { status: 204, headers: buildCorsHeaders(check.corsOrigin) });
}

export async function POST(request: NextRequest) {
  const check = await verifyDefinedDns(request);
  if (!check.allowed || !check.integration) {
    return Response.json(
      {
        error:
          check.reason ||
          "Forbidden: Request origin/DNS or X-API-Key is not authorized for API integration",
      },
      { status: 403 }
    );
  }

  const corsHeaders = buildCorsHeaders(check.corsOrigin);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400, headers: corsHeaders });
  }

  const docDate = parseInputDate(typeof body.date === "string" ? body.date : undefined);
  if (!docDate) {
    return Response.json(
      { error: "Invalid date format. Use YYYY-MM-DD or DD/MM/YYYY" },
      { status: 400, headers: corsHeaders }
    );
  }
  const year = docDate.getUTCFullYear();

  const rawPrefix =
    typeof body.prefix === "string" && body.prefix.trim()
      ? body.prefix.trim().toUpperCase()
      : check.integration.defaultPrefix?.toUpperCase() || "";

  if (!rawPrefix) {
    return Response.json(
      { error: "prefix is required (no default prefix configured for this DNS)" },
      { status: 400, headers: corsHeaders }
    );
  }

  const validPrefix = await prisma.systemCode.findFirst({
    where: {
      type: { equals: "PREFIX", mode: "insensitive" },
      value: { equals: rawPrefix, mode: "insensitive" },
    },
  });
  if (!validPrefix) {
    return Response.json(
      { error: `Invalid prefix "${rawPrefix}"` },
      { status: 400, headers: corsHeaders }
    );
  }

  const sender = await resolveStaff({
    id: body.senderId,
    name: body.senderName ?? body.sender,
    email: body.senderEmail,
    initial: body.senderInitial,
    staffNo: body.senderStaffNo,
  });
  const drafter = await resolveStaff({
    id: body.draftedById,
    name: body.draftedByName ?? body.draftedBy,
    email: body.draftedByEmail,
    initial: body.draftedByInitial,
    staffNo: body.draftedByStaffNo,
  });

  if (!sender || !drafter) {
    return Response.json(
      { error: "Invalid or inactive sender / draftedBy" },
      { status: 400, headers: corsHeaders }
    );
  }

  const sendTo = typeof body.sendTo === "string" ? body.sendTo.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const remarks =
    typeof body.remarks === "string" && body.remarks.trim() ? body.remarks.trim() : null;
  const dryRun = body.dryRun === true;

  if (!sendTo || !description) {
    return Response.json(
      { error: "sendTo and description are required" },
      { status: 400, headers: corsHeaders }
    );
  }

  const lastDoc = await prisma.documentLog.findFirst({
    where: {
      prefix: validPrefix.value,
      date: {
        gte: new Date(`${year}-01-01`),
        lt: new Date(`${year + 1}-01-01`),
      },
    },
    orderBy: { sequence: "desc" },
  });

  const sequence = (lastDoc?.sequence || 0) + 1;
  const seqStr = String(sequence).padStart(3, "0");
  const senderInitial = sender.initial.toUpperCase();
  const drafterInitial = drafter.initial.toLowerCase();
  const reference = `${validPrefix.value}/${senderInitial}/${seqStr}/${year}/${drafterInitial}`;

  if (dryRun) {
    return Response.json(
      {
        dryRun: true,
        reference,
        prefix: validPrefix.value,
        sequence,
        year,
        date: docDate.toISOString().split("T")[0],
        sender: { id: sender.id, name: sender.name, initial: sender.initial },
        draftedBy: { id: drafter.id, name: drafter.name, initial: drafter.initial },
        sendTo,
        description,
        remarks,
      },
      { status: 200, headers: corsHeaders }
    );
  }

  const existing = await prisma.documentLog.findUnique({ where: { reference } });
  if (existing) {
    return Response.json(
      { error: "Duplicate reference number" },
      { status: 409, headers: corsHeaders }
    );
  }

  const doc = await prisma.documentLog.create({
    data: {
      date: docDate,
      prefix: validPrefix.value,
      senderId: sender.id,
      sequence,
      draftedById: drafter.id,
      reference,
      sendTo,
      description,
      remarks,
    },
    include: { sender: true, draftedBy: true },
  });

  await prisma.auditLog.create({
    data: {
      documentId: doc.id,
      reference: doc.reference,
      userName: `API Integration (${check.integration.name})`,
      description: `Created via API integration from ${check.integration.dns}`,
    },
  });

  return Response.json(
    {
      id: doc.id,
      reference: doc.reference,
      prefix: doc.prefix,
      sequence: doc.sequence,
      year,
      date: doc.date.toISOString().split("T")[0],
      sender: { id: doc.sender.id, name: doc.sender.name, initial: doc.sender.initial },
      draftedBy: {
        id: doc.draftedBy.id,
        name: doc.draftedBy.name,
        initial: doc.draftedBy.initial,
      },
      sendTo: doc.sendTo,
      description: doc.description,
      remarks: doc.remarks,
    },
    { status: 201, headers: corsHeaders }
  );
}
