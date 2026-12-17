import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAuth } from "@/lib/api-auth";
import { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const session = await requireAuth();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const year = searchParams.get("year");
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "50");

  const where = year
    ? {
        date: {
          gte: new Date(`${year}-01-01`),
          lt: new Date(`${parseInt(year) + 1}-01-01`),
        },
      }
    : {};

  const [logs, total] = await Promise.all([
    prisma.documentLog.findMany({
      where,
      include: { sender: true, draftedBy: true },
      orderBy: { sequence: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.documentLog.count({ where }),
  ]);

  return Response.json({ logs, total, page, limit });
}

export async function POST(request: NextRequest) {
  const session = await requireAuth();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const docDate = new Date(body.date);
  const year = docDate.getFullYear();

  const sender = await prisma.staff.findUnique({ where: { id: body.senderId } });
  const drafter = await prisma.staff.findUnique({ where: { id: body.draftedById } });

  if (!sender || !drafter) {
    return Response.json({ error: "Invalid sender or drafter" }, { status: 400 });
  }

  const lastDoc = await prisma.documentLog.findFirst({
    where: {
      prefix: body.prefix,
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
  const reference = `${body.prefix}/${senderInitial}/${seqStr}/${year}/${drafterInitial}`;

  const existing = await prisma.documentLog.findUnique({ where: { reference } });
  if (existing) {
    return Response.json({ error: "Duplicate reference number" }, { status: 409 });
  }

  const doc = await prisma.documentLog.create({
    data: {
      date: docDate,
      prefix: body.prefix,
      senderId: body.senderId,
      sequence,
      draftedById: body.draftedById,
      reference,
      sendTo: body.sendTo,
      description: body.description,
      remarks: body.remarks || null,
    },
    include: { sender: true, draftedBy: true },
  });

  return Response.json(doc, { status: 201 });
}

export async function PUT(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: "Forbidden: System Admin access required" }, { status: 403 });

  const body = await request.json();
  const { id, senderId, draftedById, sendTo, description, remarks } = body;

  if (!id) return Response.json({ error: "Missing id" }, { status: 400 });

  const existing = await prisma.documentLog.findUnique({
    where: { id },
    include: { sender: true, draftedBy: true },
  });
  if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

  const sender = await prisma.staff.findUnique({ where: { id: senderId } });
  const drafter = await prisma.staff.findUnique({ where: { id: draftedById } });
  if (!sender || !drafter) return Response.json({ error: "Invalid sender or drafter" }, { status: 400 });

  const changes: string[] = [];
  if (existing.senderId !== senderId) {
    changes.push(`Name of Sender changed from [${existing.sender.name}] to [${sender.name}]`);
  }
  if (existing.draftedById !== draftedById) {
    changes.push(`Drafted By changed from [${existing.draftedBy.name}] to [${drafter.name}]`);
  }
  if (existing.sendTo !== sendTo) {
    changes.push(`Send To changed from [${existing.sendTo}] to [${sendTo}]`);
  }
  if (existing.description !== description) {
    changes.push(`Document Description changed from [${existing.description}] to [${description}]`);
  }
  if ((existing.remarks || "") !== (remarks || "")) {
    changes.push(`Remarks changed from [${existing.remarks || ""}] to [${remarks || ""}]`);
  }

  const seqStr = String(existing.sequence).padStart(3, "0");
  const year = new Date(existing.date).getFullYear();
  const reference = `${existing.prefix}/${sender.initial.toUpperCase()}/${seqStr}/${year}/${drafter.initial.toLowerCase()}`;

  if (existing.reference !== reference) {
    changes.push(`Reference No. changed from [${existing.reference}] to [${reference}]`);
  }

  const doc = await prisma.documentLog.update({
    where: { id },
    data: {
      senderId,
      draftedById,
      sendTo,
      description,
      remarks: remarks || null,
      reference,
    },
    include: { sender: true, draftedBy: true },
  });

  if (changes.length > 0) {
    const userName = session.user?.name || session.user?.email || "Unknown";
    await prisma.auditLog.create({
      data: {
        documentId: id,
        reference: doc.reference,
        userName,
        description: changes.join("; "),
      },
    });
  }

  return Response.json(doc);
}

export async function DELETE(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: "Forbidden: System Admin access required" }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const id = parseInt(searchParams.get("id") || "0");
  await prisma.documentLog.delete({ where: { id } });
  return Response.json({ success: true });
}
