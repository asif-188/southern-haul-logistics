import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { leads } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { LEAD_STATUSES } from "@/lib/constants";

const updateLeadSchema = z.object({
  companyName: z.string().min(2).optional(),
  contactPerson: z.string().min(2).optional(),
  mobile: z.string().min(8).optional(),
  email: z.string().optional(),
  gstNumber: z.string().optional(),
  panNumber: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  leadSource: z.string().optional(),
  assignedCreatorId: z.coerce.number().int().nullable().optional(),
  followUpDate: z.string().nullable().optional(),
  status: z.enum(LEAD_STATUSES).optional(),
  remarks: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id } = await context.params;
    const leadId = Number(id);
    if (!Number.isInteger(leadId)) throw new ApiError("Invalid lead ID", 400);

    const db = await getDb();
    const [lead] = await db.select().from(leads).where(eq(leads.id, leadId)).limit(1);
    if (!lead) throw new ApiError("Lead not found", 404);
    return NextResponse.json({ lead });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission("canManageLeads");
    const { id } = await context.params;
    const leadId = Number(id);
    if (!Number.isInteger(leadId)) throw new ApiError("Invalid lead ID", 400);

    const body = updateLeadSchema.parse(await req.json());
    const db = await getDb();
    const [existing] = await db.select().from(leads).where(eq(leads.id, leadId)).limit(1);
    if (!existing) throw new ApiError("Lead not found", 404);

    const [updated] = await db
      .update(leads)
      .set({
        ...(body.companyName !== undefined ? { companyName: body.companyName.trim() } : {}),
        ...(body.contactPerson !== undefined ? { contactPerson: body.contactPerson.trim() } : {}),
        ...(body.mobile !== undefined ? { mobile: body.mobile.trim() } : {}),
        ...(body.email !== undefined ? { email: body.email.trim() } : {}),
        ...(body.gstNumber !== undefined ? { gstNumber: body.gstNumber.trim().toUpperCase() } : {}),
        ...(body.panNumber !== undefined ? { panNumber: body.panNumber.trim().toUpperCase() } : {}),
        ...(body.address !== undefined ? { address: body.address.trim() } : {}),
        ...(body.city !== undefined ? { city: body.city.trim() } : {}),
        ...(body.state !== undefined ? { state: body.state.trim() } : {}),
        ...(body.leadSource !== undefined ? { leadSource: body.leadSource.trim() } : {}),
        ...(body.assignedCreatorId !== undefined ? { assignedCreatorId: body.assignedCreatorId } : {}),
        ...(body.followUpDate !== undefined ? { followUpDate: body.followUpDate || null } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.remarks !== undefined ? { remarks: body.remarks.trim() } : {}),
        updatedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(leads.id, leadId))
      .returning();

    await logAudit(db, {
      user,
      action: "UPDATE",
      entityType: "LEAD",
      entityId: updated.id,
      entityCode: updated.leadCode,
      summary: `Updated Lead ${updated.leadCode} (${updated.status})`,
    });

    return NextResponse.json({ lead: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission("canDeleteRecords");
    const { id } = await context.params;
    const leadId = Number(id);
    if (!Number.isInteger(leadId)) throw new ApiError("Invalid lead ID", 400);

    const db = await getDb();
    const [existing] = await db.select().from(leads).where(eq(leads.id, leadId)).limit(1);
    if (!existing) throw new ApiError("Lead not found", 404);
    if (existing.convertedShipperId) {
      throw new ApiError("Cannot delete a lead that has already been converted to a Shipper.", 409);
    }

    await db.delete(leads).where(eq(leads.id, leadId));
    await logAudit(db, {
      user,
      action: "DELETE",
      entityType: "LEAD",
      entityId: leadId,
      entityCode: existing.leadCode,
      summary: `Deleted Lead ${existing.leadCode} (${existing.companyName})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
