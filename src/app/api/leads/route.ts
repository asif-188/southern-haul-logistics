import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { generateSequentialCode, getDb } from "@/db";
import { leads, users } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { LEAD_STATUSES } from "@/lib/constants";

const leadSchema = z.object({
  companyName: z.string().min(2),
  contactPerson: z.string().min(2),
  mobile: z.string().min(8),
  email: z.string().optional().default(""),
  gstNumber: z.string().optional().default(""),
  panNumber: z.string().optional().default(""),
  address: z.string().optional().default(""),
  city: z.string().optional().default(""),
  state: z.string().optional().default(""),
  leadSource: z.string().min(1).default("Route Prospecting"),
  assignedCreatorId: z.coerce.number().int().nullable().optional(),
  followUpDate: z.string().nullable().optional(),
  status: z.enum(LEAD_STATUSES).default("New"),
  remarks: z.string().optional().default(""),
});

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status")?.trim();

    const db = await getDb();
    const conditions = [];
    if (status && status !== "ALL") {
      conditions.push(eq(leads.status, status));
    }
    if (search) {
      const q = `%${search}%`;
      conditions.push(
        or(
          ilike(leads.leadCode, q),
          ilike(leads.companyName, q),
          ilike(leads.contactPerson, q),
          ilike(leads.mobile, q),
          ilike(leads.city, q)
        )
      );
    }

    const rows = await db
      .select({
        id: leads.id,
        leadCode: leads.leadCode,
        companyName: leads.companyName,
        contactPerson: leads.contactPerson,
        mobile: leads.mobile,
        email: leads.email,
        gstNumber: leads.gstNumber,
        panNumber: leads.panNumber,
        address: leads.address,
        city: leads.city,
        state: leads.state,
        leadSource: leads.leadSource,
        assignedCreatorId: leads.assignedCreatorId,
        assignedCreatorName: users.name,
        followUpDate: leads.followUpDate,
        status: leads.status,
        remarks: leads.remarks,
        convertedShipperId: leads.convertedShipperId,
        convertedAt: leads.convertedAt,
        createdAt: leads.createdAt,
        updatedAt: leads.updatedAt,
      })
      .from(leads)
      .leftJoin(users, eq(leads.assignedCreatorId, users.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(leads.id));

    return NextResponse.json({ leads: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canManageLeads");
    const body = leadSchema.parse(await req.json());
    const db = await getDb();

    const leadCode = await generateSequentialCode("LEAD-", "leads", "lead_code");

    const [created] = await db
      .insert(leads)
      .values({
        leadCode,
        companyName: body.companyName.trim(),
        contactPerson: body.contactPerson.trim(),
        mobile: body.mobile.trim(),
        email: body.email.trim(),
        gstNumber: body.gstNumber.trim().toUpperCase(),
        panNumber: body.panNumber.trim().toUpperCase(),
        address: body.address.trim(),
        city: body.city.trim(),
        state: body.state.trim(),
        leadSource: body.leadSource.trim(),
        assignedCreatorId: body.assignedCreatorId ?? user.id,
        followUpDate: body.followUpDate || null,
        status: body.status,
        remarks: body.remarks.trim(),
        createdById: user.id,
        updatedById: user.id,
      })
      .returning();

    await logAudit(db, {
      user,
      action: "CREATE",
      entityType: "LEAD",
      entityId: created.id,
      entityCode: created.leadCode,
      summary: `Created Lead ${created.leadCode} (${created.companyName})`,
    });

    return NextResponse.json({ lead: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
