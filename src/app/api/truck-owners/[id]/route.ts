import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { bills, documents, trips, truckOwners, vehicles } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";

const updateOwnerSchema = z.object({
  ownerName: z.string().min(2).optional(),
  companyName: z.string().optional(),
  mobile: z.string().min(8).optional(),
  email: z.string().optional(),
  address: z.string().optional(),
  panNumber: z.string().optional(),
  gstNumber: z.string().optional(),
  bankAccountName: z.string().optional(),
  bankAccountNumber: z.string().optional(),
  bankName: z.string().optional(),
  ifscCode: z.string().optional(),
  paymentDetails: z.string().optional(),
  tdsCategory: z.enum(["Individual/HUF", "Company/Firm", "Exempt"]).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id } = await context.params;
    const ownerId = Number(id);
    if (!Number.isInteger(ownerId)) throw new ApiError("Invalid owner ID", 400);

    const db = await getDb();
    const [owner] = await db
      .select()
      .from(truckOwners)
      .where(eq(truckOwners.id, ownerId))
      .limit(1);
    if (!owner) throw new ApiError("Truck Owner not found", 404);

    const [ownerVehicles, ownerTrips, ownerBills, allDocs] = await Promise.all([
      db.select().from(vehicles).where(eq(vehicles.ownerId, ownerId)).orderBy(desc(vehicles.id)),
      db.select().from(trips).where(eq(trips.ownerId, ownerId)).orderBy(desc(trips.id)),
      db.select().from(bills).where(eq(bills.ownerId, ownerId)).orderBy(desc(bills.id)),
      db.select().from(documents).where(eq(documents.entityId, ownerId)).orderBy(desc(documents.id)),
    ]);

    return NextResponse.json({
      owner,
      vehicles: ownerVehicles,
      trips: ownerTrips,
      bills: ownerBills,
      documents: allDocs.filter((d) => d.entityType === "TRUCK_OWNER"),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission("canManageTruckers");
    const { id } = await context.params;
    const ownerId = Number(id);
    if (!Number.isInteger(ownerId)) throw new ApiError("Invalid owner ID", 400);

    const body = updateOwnerSchema.parse(await req.json());
    const db = await getDb();

    const [existing] = await db
      .select()
      .from(truckOwners)
      .where(eq(truckOwners.id, ownerId))
      .limit(1);
    if (!existing) throw new ApiError("Truck Owner not found", 404);

    const [updated] = await db
      .update(truckOwners)
      .set({
        ...(body.ownerName !== undefined ? { ownerName: body.ownerName.trim() } : {}),
        ...(body.companyName !== undefined ? { companyName: body.companyName.trim() } : {}),
        ...(body.mobile !== undefined ? { mobile: body.mobile.trim() } : {}),
        ...(body.email !== undefined ? { email: body.email.trim() } : {}),
        ...(body.address !== undefined ? { address: body.address.trim() } : {}),
        ...(body.panNumber !== undefined ? { panNumber: body.panNumber.trim().toUpperCase() } : {}),
        ...(body.gstNumber !== undefined ? { gstNumber: body.gstNumber.trim().toUpperCase() } : {}),
        ...(body.bankAccountName !== undefined
          ? { bankAccountName: body.bankAccountName.trim() }
          : {}),
        ...(body.bankAccountNumber !== undefined
          ? { bankAccountNumber: body.bankAccountNumber.trim() }
          : {}),
        ...(body.bankName !== undefined ? { bankName: body.bankName.trim() } : {}),
        ...(body.ifscCode !== undefined ? { ifscCode: body.ifscCode.trim().toUpperCase() } : {}),
        ...(body.paymentDetails !== undefined ? { paymentDetails: body.paymentDetails.trim() } : {}),
        ...(body.tdsCategory !== undefined ? { tdsCategory: body.tdsCategory } : {}),
        updatedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(truckOwners.id, ownerId))
      .returning();

    await logAudit(db, {
      user,
      action: "UPDATE",
      entityType: "TRUCK_OWNER",
      entityId: updated.id,
      entityCode: updated.ownerCode,
      summary: `Updated Truck Owner ${updated.ownerCode} (${updated.ownerName})`,
    });

    return NextResponse.json({ owner: updated });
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
    const ownerId = Number(id);
    if (!Number.isInteger(ownerId)) throw new ApiError("Invalid owner ID", 400);

    const db = await getDb();
    const [existing] = await db
      .select()
      .from(truckOwners)
      .where(eq(truckOwners.id, ownerId))
      .limit(1);
    if (!existing) throw new ApiError("Truck Owner not found", 404);

    const [hasVehicle] = await db
      .select({ id: vehicles.id })
      .from(vehicles)
      .where(eq(vehicles.ownerId, ownerId))
      .limit(1);
    if (hasVehicle) {
      throw new ApiError("Cannot delete Truck Owner who still has registered vehicles.", 409);
    }

    await db.delete(truckOwners).where(eq(truckOwners.id, ownerId));
    await logAudit(db, {
      user,
      action: "DELETE",
      entityType: "TRUCK_OWNER",
      entityId: ownerId,
      entityCode: existing.ownerCode,
      summary: `Deleted Truck Owner ${existing.ownerCode} (${existing.ownerName})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
