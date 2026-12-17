import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildCorsHeaders, verifyDefinedDns } from "@/lib/api-dns";

export async function OPTIONS(request: NextRequest) {
  const check = await verifyDefinedDns(request, { isPreflight: true });
  if (!check.allowed) {
    return Response.json({ error: "Forbidden: DNS not allowed" }, { status: 403 });
  }
  return new Response(null, { status: 204, headers: buildCorsHeaders(check.corsOrigin) });
}

export async function GET(request: NextRequest) {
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

  const staff = await prisma.staff.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      initial: true,
      staffNo: true,
      email: true,
    },
  });

  return Response.json(
    {
      staff,
      senders: staff,
      draftedBy: staff,
    },
    { status: 200, headers: corsHeaders }
  );
}
